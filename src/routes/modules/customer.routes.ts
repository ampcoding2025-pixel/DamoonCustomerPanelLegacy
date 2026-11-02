import { Router, type Request, type Response } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireCustomer } from "../../middleware/auth";
import type { DidarRecord } from "../../models/didar-user";
import { SerializeCustomer } from "../../utils/customer-access";
import { InvoiceKindClass } from "../../utils/didar-invoice";
import { BuildCustomerReports, LoadCustomerInsights, TomanLabel } from "../../utils/customer-insights";
import { DecideCustomerProforma, FaNumber, LoadCustomerProforma, LoadPanelCustomer } from "../../utils/purchase-request";
import { GetErrorMessage, GetErrorStatus } from "../../utils/http-error";
import { IRAN_BANKS, ListCustomerPayments, SubmitCustomerPayment } from "../../utils/customer-payments";

/** Deals the customer can attach a payment to (only requests already linked to a Didar deal). */
function paymentDealOptions(requests: Array<{ didarDealId: string; title: string; displayCode?: string }>) {
  return requests
    .filter((item) => item.didarDealId)
    .map((item) => ({ id: item.didarDealId, title: item.displayCode ? `${item.title} (${item.displayCode})` : item.title }));
}

const REQUEST_TABS = ["demands", "proformas", "invoices"] as const;
const FINANCE_TABS = ["payments", "status", "submit"] as const;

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

      const insights = await LoadCustomerInsights(String(customer._id), String(customer.Id || ""));
      const draft = req.session.paymentDraft || null;
      delete req.session.paymentDraft;
      res.render("finance", {
        title: "مالی",
        page: "finance",
        tab: pickTab(FINANCE_TABS, req.query.tab),
        insights,
        TomanLabel,
        FaNumber,
        submittedPayments: await ListCustomerPayments(String(customer._id)),
        dealOptions: paymentDealOptions(insights.requests),
        banks: IRAN_BANKS,
        draft,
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

  router.post(
    "/finance/payments",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const customer = await CurrentCustomer(req, res);
      if (!customer) {
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const insights = await LoadCustomerInsights(String(customer._id), String(customer.Id || ""));
      const result = await SubmitCustomerPayment(
        {
          mongoId: String(customer._id),
          didarId: String(customer.Id || ""),
          name: String(req.session.user?.fullName || customer.DisplayName || ""),
        },
        body,
        paymentDealOptions(insights.requests)
      );
      if (!result.ok) {
        // Keep what the customer typed so a fix doesn't mean retyping the whole form.
        req.session.paymentDraft = { values: Object.fromEntries(Object.entries(body).map(([k, v]) => [k, String(v ?? "").slice(0, 500)])), errors: result.errors };
        req.session.flash = { type: "error", message: "اطلاعات پرداخت کامل یا درست نیست؛ موارد مشخص‌شده را اصلاح کنید." };
      } else {
        req.session.flash = { type: "ok", message: "پرداخت شما ثبت شد و پس از بررسی واحد مالی، وضعیت آن همین‌جا به‌روز می‌شود." };
      }
      res.redirect("/finance?tab=submit#payment-form");
    })
  );

  // Page shell only; the sheet is filled client-side from /api/proformas/:id so the browser never talks to Didar.
  router.get("/proformas/:id", RequireCustomer, (req, res) => {
    res.render("proforma", { title: "پیش‌فاکتور", page: "requests", quoteId: String(req.params.id || "").replace(/\D/g, "") });
  });

  router.get(
    "/api/proformas/:id",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const customer = await LoadPanelCustomer(String(req.session.user?.id || ""));
      if (!customer) {
        res.status(401).json({ ok: false, message: "حساب کاربری یافت نشد." });
        return;
      }
      try {
        const proforma = await LoadCustomerProforma(String(customer._id), String(customer.Id || ""), req.params.id);
        res.json({ ok: true, proforma });
      } catch (err) {
        res.status(GetErrorStatus(err)).json({ ok: false, message: GetErrorMessage(err, "دریافت پیش‌فاکتور انجام نشد.") });
      }
    })
  );

  router.post(
    "/api/proformas/:id/decision",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      const customer = await LoadPanelCustomer(String(sessionUser?.id || ""));
      if (!sessionUser || !customer) {
        res.status(401).json({ ok: false, message: "حساب کاربری یافت نشد." });
        return;
      }
      try {
        const decision = await DecideCustomerProforma(
          String(customer._id),
          String(customer.Id || ""),
          String(sessionUser.fullName || customer.DisplayName || ""),
          req.params.id,
          req.body?.decision,
          req.body?.note
        );
        res.json({ ok: true, message: "پاسخ شما ثبت شد و برای کارشناس فروش در دیدار ارسال شد.", decision });
      } catch (err) {
        res.status(GetErrorStatus(err)).json({ ok: false, message: GetErrorMessage(err, "ثبت پاسخ انجام نشد.") });
      }
    })
  );

  return router;
}
