import { Router, type Request, type Response } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireCustomer } from "../../middleware/auth";
import type { DidarRecord } from "../../models/didar-user";
import { SerializeCustomer } from "../../utils/customer-access";
import { InvoiceKindClass } from "../../utils/didar-invoice";
import { BuildCustomerReports, LoadCustomerInsights, TomanLabel } from "../../utils/customer-insights";
import { FaNumber, LoadPanelCustomer } from "../../utils/purchase-request";

const REQUEST_TABS = ["demands", "proformas", "invoices"] as const;
const FINANCE_TABS = ["payments", "status"] as const;

function pickTab<T extends readonly string[]>(tabs: T, value: unknown): T[number] {
  const tab = String(value || "");
  return (tabs as readonly string[]).includes(tab) ? (tab as T[number]) : tabs[0];
}

/** Loads the signed-in customer, refreshing the session; ends the session when the customer is gone. */
async function CurrentCustomer(req: Request, res: Response): Promise<DidarRecord | null> {
  const sessionUser = req.session.user;
  if (!sessionUser) {
    res.redirect("/login");
    return null;
  }

  const customer = await LoadPanelCustomer(sessionUser.id);
  if (!customer) {
    req.session.destroy(() => {
      res.redirect("/login");
    });
    return null;
  }

  req.session.user = SerializeCustomer(customer);
  return customer;
}

/** Registers the customer requests, finance and reports sections. */
export function CreateCustomerRoutes(): Router {
  const router = Router();

  router.get(
    "/requests",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const customer = await CurrentCustomer(req, res);
      if (!customer) {
        return;
      }

      const tab = pickTab(REQUEST_TABS, req.query.tab);
      const insights = tab === "demands" ? null : await LoadCustomerInsights(String(customer._id), String(customer.Id || ""));
      res.render("requests", {
        title: "درخواست‌ها",
        page: "requests",
        tab,
        insights,
        InvoiceKindClass,
        FaNumber,
      });
    })
  );

  router.get(
    "/finance",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const customer = await CurrentCustomer(req, res);
      if (!customer) {
        return;
      }

      res.render("finance", {
        title: "مالی",
        page: "finance",
        tab: pickTab(FINANCE_TABS, req.query.tab),
        insights: await LoadCustomerInsights(String(customer._id), String(customer.Id || "")),
        TomanLabel,
        FaNumber,
      });
    })
  );

  router.get(
    "/reports",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const customer = await CurrentCustomer(req, res);
      if (!customer) {
        return;
      }

      const insights = await LoadCustomerInsights(String(customer._id), String(customer.Id || ""));
      res.render("reports", {
        title: "گزارش‌ها",
        page: "reports",
        insights,
        reports: await BuildCustomerReports(String(customer._id), insights),
        TomanLabel,
        FaNumber,
      });
    })
  );

  return router;
}
