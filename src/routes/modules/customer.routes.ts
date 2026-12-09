import { Router, type Request, type Response } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireCustomer } from "../../middleware/auth";
import type { DidarRecord } from "../../models/didar-user";
import { SerializeCustomer } from "../../utils/customer-access";
import { InvoiceKindClass } from "../../utils/didar-invoice";
import { BuildCustomerReports, FinanceForYear, LoadCustomerInsights, RialLabel } from "../../utils/customer-insights";
import { InvoiceYearOptions, SelectedInvoiceYear } from "../../utils/customer-finance";
import { CreatePurchaseRequest, DecideCustomerProforma, FaNumber, FormatPurchaseHistoryForApi, ListPurchaseRequests, LoadCustomerProforma, LoadPanelCustomer, ManualItemsNote, ParsePurchaseItems } from "../../utils/purchase-request";
import { CustomerMessage, GetErrorStatus, HttpError } from "../../utils/http-error";
import { AttachCaptcha, ConsumeCaptcha } from "../../utils/captcha";
import { PanelBaseUrl } from "../helpers/request";
import { AcceptRequestFiles } from "../helpers/respond";
import { IRAN_BANKS, ListCustomerPayments, SubmitCustomerPayment } from "../../utils/customer-payments";
import { LoadSqlInvoices, LoadCustomerSqlInvoices, LoadSqlInvoiceItems } from "../../utils/sql-invoices";
import { LoadProductCatalog } from "../../utils/product-catalog";
import { ExpertContactLinks, ExpertContactsForOwner } from "../../utils/expert-access";
import { OwnerIdFromRecord, ToDidarView } from "../../utils/didar-view";

/** Deals the customer can attach a payment to (only requests already linked to a Didar deal). */
function paymentDealOptions(requests: Array<{ didarDealId: string; title: string; displayCode?: string }>) {
  return requests
    .filter((item) => item.didarDealId)
    .map((item) => ({ id: item.didarDealId, title: item.displayCode ? `${item.title} (${item.displayCode})` : item.title }));
}

// Proformas have no tab of their own: each request card lists its issued proformas.
const REQUEST_TABS = ["demands", "invoices"] as const;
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
      const insights = tab === "demands" ? null : {
        requests: FormatPurchaseHistoryForApi(await ListPurchaseRequests(String(customer._id), String(customer.Id || ""))),
      };
      const orderCode = typeof req.query.order === "string" ? req.query.order.trim().slice(0, 50) : "";
      let invoiceError = false;
      let sqlInvoices: Awaited<ReturnType<typeof LoadSqlInvoices>> = [];
      let invoiceYears: string[] = [];
      let selectedYear = "";
      if (insights) {
        const orders = insights.requests.filter(order => !orderCode || order.displayCode === orderCode);
        try {
          const loaded = orderCode
            ? await LoadSqlInvoices(orders.map(order => order.didarDealId))
            : await LoadCustomerSqlInvoices(orders.map(order => order.didarDealId), String(customer.CompanyId || ""));
          invoiceYears = InvoiceYearOptions(loaded.map((invoice) => invoice.fiscalYear));
          selectedYear = SelectedInvoiceYear(req.query.year, invoiceYears);
          sqlInvoices = selectedYear ? loaded.filter((invoice) => String(invoice.fiscalYear) === selectedYear) : loaded;
        } catch {
          invoiceError = true;
          console.error("Customer SQL invoice lookup failed");
        }
      }
      res.render("requests", {
        title: "درخواست‌ها",
        page: "requests",
        tab,
        insights,
        sqlInvoices,
        invoiceYears,
        selectedYear,
        invoiceError,
        orderCode,
        InvoiceKindClass,
        FaNumber,
      });
    })
  );

  router.get("/invoices/:id", RequireCustomer, asyncHandler(async (req, res) => {
    const customer = await CurrentCustomer(req, res);
    if (!customer) return;
    const id = String(req.params.id || "");
    if (!/^\d{1,30}$/.test(id)) throw new HttpError("فاکتور پیدا نشد.", 404);
    const orders = await ListPurchaseRequests(String(customer._id), String(customer.Id || ""));
    const invoices = await LoadCustomerSqlInvoices(orders.map(order => String(order.didarDealId || "")), String(customer.CompanyId || ""));
    const invoice = invoices.find(invoice => invoice.id === id);
    if (!invoice) throw new HttpError("فاکتور پیدا نشد.", 404);
    res.render("invoice", {
      title: `فاکتور ${invoice.code}`, page: "requests", invoice,
      items: await LoadSqlInvoiceItems([invoice]), RialLabel, FaNumber,
    });
  }));

  router.get("/requests/new", RequireCustomer, asyncHandler(async (req, res) => {
    const customer = await CurrentCustomer(req, res);
    if (!customer) {
      return;
    }
    const draft = req.session.requestDraft || "";
    delete req.session.requestDraft;
    const contacts = await ExpertContactsForOwner(OwnerIdFromRecord(ToDidarView(customer)));
    const expertContact = contacts ? { name: contacts.name, links: ExpertContactLinks(contacts) } : null;
    const categories = await LoadProductCatalog();
    const catalogTree = categories
      .filter((category) => category.count > 0)
      .map((category) => ({
        id: category.id,
        title: category.title,
        children: category.children.map((child) => ({
          id: child.id,
          title: child.title,
          groups: child.groups.length > 1 ? child.groups.map((group) => ({ id: group.id, title: group.title })) : [],
        })),
      }));
    res.render("request-new", {
      title: "ثبت درخواست",
      page: "request-new",
      draft,
      captchaImage: AttachCaptcha(req),
      catalogTree,
      expertContact,
    });
  }));

  router.post(
    "/requests/new",
    RequireCustomer,
    AcceptRequestFiles,
    asyncHandler(async (req, res) => {
      const customer = await CurrentCustomer(req, res);
      if (!customer) {
        return;
      }
      const description = String(req.body?.description ?? "").trim().slice(0, 2000);
      try {
        if (!ConsumeCaptcha(req, String(req.body?.captcha ?? ""))) {
          throw new HttpError("کد امنیتی صحیح نیست؛ لطفاً دوباره وارد کنید.", 400);
        }
        const rawItems = String(req.body?.items ?? "").trim();
        const items = rawItems && rawItems !== "[]" ? ParsePurchaseItems(rawItems) : [];
        const manual = ManualItemsNote(req.body?.manualItems ?? "");
        const uploaded = Array.isArray(req.files) ? req.files : [];
        if (!items.length && !manual.count && !uploaded.length && description.length < 5) {
          throw new HttpError("لطفاً دست‌کم یک کالا یا فایل اضافه کنید، یا درخواست خود را در چند کلمه شرح دهید.", 400);
        }
        const note = [description, manual.note].filter(Boolean).join("\n\n");
        await CreatePurchaseRequest(customer, items, note, uploaded, PanelBaseUrl(req));
        req.session.flash = {
          type: "ok",
          message: "درخواست شما با موفقیت ثبت شد. کارشناسان ما به‌زودی با شما تماس خواهند گرفت.",
          clearCart: items.length > 0,
        };
        res.redirect("/requests");
      } catch (err) {
        req.session.requestDraft = description;
        req.session.flash = {
          type: "error",
          message: err instanceof HttpError && err.status < 500 ? CustomerMessage(err, "ثبت درخواست انجام نشد. لطفاً چند دقیقه دیگر دوباره تلاش کنید.") : "ثبت درخواست انجام نشد. لطفاً چند دقیقه دیگر دوباره تلاش کنید.",
        };
        res.redirect("/requests/new");
      }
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

      const loaded = await LoadCustomerInsights(String(customer._id), String(customer.Id || ""));
      const invoiceYears = InvoiceYearOptions(loaded.invoices.map((invoice) => invoice.fiscalYear));
      const selectedYear = SelectedInvoiceYear(req.query.year, invoiceYears);
      const insights = FinanceForYear(loaded, selectedYear);
      const draft = req.session.paymentDraft || null;
      delete req.session.paymentDraft;
      res.render("finance", {
        title: "مالی",
        page: "finance",
        tab: pickTab(FINANCE_TABS, req.query.tab),
        insights,
        invoiceYears,
        selectedYear,
        RialLabel,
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
        RialLabel,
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
        req.session.flash = { type: "error", message: "برخی از اطلاعات پرداخت ناقص یا نادرست است. لطفاً موارد مشخص‌شده را اصلاح کنید." };
      } else {
        req.session.flash = { type: "ok", message: "پرداخت شما با موفقیت ثبت شد. پس از بررسی واحد مالی، وضعیت آن در همین بخش به‌روز می‌شود." };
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
        res.status(401).json({ ok: false, message: "حساب کاربری شما یافت نشد. لطفاً دوباره وارد شوید." });
        return;
      }
      try {
        const proforma = await LoadCustomerProforma(String(customer._id), String(customer.Id || ""), req.params.id);
        res.json({ ok: true, proforma });
      } catch (err) {
        res.status(GetErrorStatus(err)).json({ ok: false, message: CustomerMessage(err, "دریافت پیش‌فاکتور انجام نشد.") });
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
        res.status(401).json({ ok: false, message: "حساب کاربری شما یافت نشد. لطفاً دوباره وارد شوید." });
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
        res.json({ ok: true, message: "پاسخ شما ثبت شد و برای کارشناس فروش ارسال شد.", decision });
      } catch (err) {
        res.status(GetErrorStatus(err)).json({ ok: false, message: CustomerMessage(err, "ثبت پاسخ انجام نشد.") });
      }
    })
  );

  return router;
}
