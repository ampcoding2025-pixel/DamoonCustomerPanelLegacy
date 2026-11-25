import assert from "node:assert/strict";
import { ConnectSql, DisconnectSql } from "../src/db/sqlserver";
import { LoadSqlInvoices } from "../src/utils/sql-invoices";

async function main() {
  assert.deepEqual(await LoadSqlInvoices([]), []);
  assert.deepEqual(await LoadSqlInvoices(["not-a-deal"]), []);
  const pool = await ConnectSql();
  const sample = await pool.request().query(`
    SELECT TOP 1 CONVERT(varchar(36), l.DidarDealId) AS dealId
    FROM dbo.vSheetLinks l
    JOIN dbo.vSheetRaw r ON r.SheetName = l.SheetName AND r.RowKey = l.RowKey AND r.DeletedAt IS NULL
    JOIN dbo.MojavezErsalFields f ON f.SheetId = r.SheetId AND f.RowKey = r.RowKey AND f.DeletedAt IS NULL
    JOIN dbo.vSepidarInvoices i ON i.QuotationNumber = TRY_CONVERT(bigint, l.SepidarQuote)
      AND TRY_CONVERT(int, i.ShamsiYear) = f.SheetYear AND i.PartyCode = f.SepidarCustomerCode
    JOIN dbo.vSepidarQuotations q ON q.Number = i.QuotationNumber
      AND q.ShamsiYear = i.ShamsiYear AND q.PartyCode = i.PartyCode
    WHERE l.LinkStatus = 'resolved' AND l.DidarDealId IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM dbo.vSheetLinks other
        WHERE TRY_CONVERT(bigint, other.SepidarQuote) = i.QuotationNumber
          AND other.DidarDealId <> l.DidarDealId)
  `);
  assert.ok(sample.recordset.length, "Expected at least one unambiguous invoice/order link");
  const dealId: string = sample.recordset[0].dealId;
  const invoices = await LoadSqlInvoices([dealId]);
  assert.ok(invoices.length, "Linked invoices should load");
  assert.ok(invoices.every(row => row.dealId.toLowerCase() === dealId.toLowerCase()));
  assert.equal(new Set(invoices.map(row => row.id)).size, invoices.length);
  assert.deepEqual(await LoadSqlInvoices(["00000000-0000-0000-0000-000000000000"]), []);
  console.log(`PASS: connection, linked invoices (${invoices.length}), deduplication, empty/invalid/unrelated orders`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(DisconnectSql);
