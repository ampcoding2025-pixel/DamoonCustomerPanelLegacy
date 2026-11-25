import assert from "node:assert/strict";
import { ConnectMongo, DisconnectMongo } from "../src/db/mongo";
import { DisconnectSql } from "../src/db/sqlserver";
import { DidarCustomer } from "../src/models/didar-customer";
import { ListPurchaseRequests } from "../src/utils/purchase-request";
import { LoadCustomerSqlInvoices } from "../src/utils/sql-invoices";
import express from "express";
import path from "node:path";
import config from "../src/config";
import { SerializeCustomer } from "../src/utils/customer-access";
import { ExposeUser } from "../src/middleware/auth";
import { CreateCustomerRoutes } from "../src/routes/modules/customer.routes";
import { FormatDidarValue } from "../src/utils/didar-view";
import { LoadCustomerInsights, BuildCustomerReports, RialLabel } from "../src/utils/customer-insights";
import { CreatePanelRoutes } from "../src/routes/modules/panel.routes";

async function main() {
  const contactId = process.argv[2];
  assert.ok(contactId, "Pass the Didar contact ID to check");
  await ConnectMongo();
  const customer = await DidarCustomer.findOne({ Id: new RegExp(`^${contactId}$`, "i") }).lean();
  assert.ok(customer, "Customer account must exist in MongoDB");
  const orders = await ListPurchaseRequests(String(customer._id), String(customer.Id));
  console.log("Authorized customer orders:", orders.length);
  console.log("Order codes:", orders.map(order => order.displayCode).join(", "));
  const invoices = await LoadCustomerSqlInvoices(orders.map(order => String(order.didarDealId || "")), String(customer.CompanyId || ""));
  console.log("Linked SQL invoices:", invoices.length);
  console.table(invoices.map(invoice => ({
    order: orders.find(order => String(order.didarDealId).toLowerCase() === invoice.dealId.toLowerCase())?.displayCode,
    invoice: invoice.code, quotation: invoice.quotationNumber, date: invoice.date, amount: invoice.amount,
  })));
  if (process.argv.includes("--assert-vira")) {
    for (const code of ["14050754", "14051481", "14051479", "14051493"]) {
      assert.ok(invoices.some(invoice => invoice.code === code), `Missing Vira invoice ${code}`);
    }
    assert.ok(!invoices.some(invoice => ["920", "1520", "8039", "2619"].includes(invoice.code)), "Other fiscal years must not leak");
  }
  if (process.argv.includes("--finance")) {
    const insights = await LoadCustomerInsights(String(customer._id), String(customer.Id));
    const reports = await BuildCustomerReports(String(customer._id), insights);
    assert.equal(insights.totals.invoiceCount, invoices.length);
    assert.equal(insights.totals.invoiced, invoices.reduce((sum, invoice) => sum + invoice.amount, 0));
    assert.equal(reports.orderedLines, insights.invoiceItems.length);
    assert.equal(reports.currencies.reduce((sum, item) => sum + item.amount, 0), insights.totals.invoiced);
    if (process.argv.includes("--assert-vira")) {
      assert.equal(insights.totals.invoiceCount, 51);
      assert.equal(insights.totals.invoiced, 118824196704);
      assert.equal(insights.totals.paid, null);
      assert.equal(insights.totals.remaining, null);
      assert.equal(insights.totals.credit, 0);
      assert.equal(insights.totals.unknownBalances, 51);
      assert.ok(reports.orderedLines > 0);
      const monthly = reports.trend.reduce((sum, month) => sum + month.invoiceAmount, 0);
      assert.ok(monthly > 0 && monthly <= insights.totals.invoiced, "Monthly report covers only the last 12 months; total covers all fiscal years");
    }
    console.log("Finance totals:", JSON.stringify(insights.totals));
    console.log("Report invoice lines:", reports.orderedLines);
  }
  if (process.argv.includes("--page")) {
    // Test-only session on an ephemeral loopback server; production login is unchanged.
    const app = express();
    app.set("view engine", "ejs");
    app.set("views", path.resolve("src/views"));
    Object.assign(app.locals, { appName: config.appName, appNameEn: config.appNameEn, FormatDidarValue });
    app.use((req, _res, next) => {
      req.session = { user: SerializeCustomer(customer) } as typeof req.session;
      next();
    });
    app.use(ExposeUser);
    app.use(CreateCustomerRoutes());
    app.use(CreatePanelRoutes());
    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    try {
      const address = server.address();
      assert.ok(address && typeof address !== "string");
      const base = `http://127.0.0.1:${address.port}/requests?tab=invoices`;
      const response = await fetch(base);
      const html = await response.text();
      assert.equal(response.status, 200);
      for (const invoice of invoices) assert.ok(html.includes(invoice.code), `Page missing ${invoice.code}`);
      if (process.argv.includes("--assert-vira")) {
        const filtered = await (await fetch(`${base}&order=24071`)).text();
        assert.ok(filtered.includes("14051493"));
        assert.ok(!filtered.includes("14051481"));
        const unrelated = await (await fetch(`${base}&order=15615`)).text();
        for (const invoice of invoices) assert.ok(!unrelated.includes(invoice.code));
      }
      console.log("PASS: full invoice page renders with the customer session; order filter isolates invoices");
      if (process.argv.includes("--finance")) {
        for (const route of ["/", "/finance", "/finance?tab=status", "/finance?tab=submit", "/reports"]) {
          const page = await fetch(`http://127.0.0.1:${address.port}${route}`);
          const body = await page.text();
          assert.equal(page.status, 200, route);
          if (process.argv.includes("--assert-vira") && route !== "/") assert.ok(body.includes(RialLabel(118824196704)), `${route}: invoice total missing`);
          if (route !== "/" || !route.includes("submit")) {
            for (const invoice of (route === "/" ? invoices.slice(0, 6) : invoices)) {
              assert.ok(body.includes(invoice.code), `${route}: missing invoice ${invoice.code}`);
            }
          }
        }
        const detail = await fetch(`http://127.0.0.1:${address.port}/invoices/${invoices[0].id}`);
        assert.equal(detail.status, 200);
        assert.ok((await detail.text()).includes(invoices[0].code));
        assert.equal((await fetch(`http://127.0.0.1:${address.port}/invoices/0`)).status, 404);
        console.log("PASS: full finance tabs and reports render with matching SQL invoice totals");
      }
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; })
  .finally(async () => { await DisconnectSql(); await DisconnectMongo(); });
