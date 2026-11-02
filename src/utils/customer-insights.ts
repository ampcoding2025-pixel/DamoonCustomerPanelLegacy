import { PurchaseRequest } from "../models/purchase-request";
import { CacheRemember } from "./cache";
import { IsUsableDidarId, ListDidarPayments } from "./didar";
import { ListDidarDealDocuments, ListDidarDealDocumentsSynced, type DidarInvoiceView } from "./didar-invoice";
import { CatalogPlacementIndex } from "./product-catalog";
import { FaNumber, FormatPurchaseHistoryForApi, ListPurchaseRequests, type PurchaseHistoryItem } from "./purchase-request";

/** Only the most recent deals are expanded into documents and payments, to bound Didar calls per page view. */
const MAX_DEALS = 30;
const DIDAR_CONCURRENCY = 4;
const TEHRAN = "Asia/Tehran";
const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

export type CustomerPaymentView = {
  id: string;
  dealId: string;
  dealTitle: string;
  dealHref: string;
  title: string;
  method: string;
  reference: string;
  amount: number;
  amountLabel: string;
  done: boolean;
  statusLabel: string;
  date: string;
  issuedAt: string;
};

export type PaymentState = "paid" | "partial" | "unpaid";

export type DealBalance = {
  dealId: string;
  dealTitle: string;
  dealHref: string;
  invoiceCount: number;
  invoiced: number;
  paid: number;
  remaining: number;
  state: PaymentState;
  stateLabel: string;
};

export type CustomerInsights = {
  requests: PurchaseHistoryItem[];
  proformas: DidarInvoiceView[];
  invoices: DidarInvoiceView[];
  payments: CustomerPaymentView[];
  balances: DealBalance[];
  totals: {
    openRequests: number;
    activeProformas: number;
    invoiceCount: number;
    unpaidInvoices: number;
    invoiced: number;
    paid: number;
    remaining: number;
  };
};

export type CategoryShare = { title: string; lines: number; quantity: number; share: number };
export type CurrencyShare = { currency: string; label: string; foreign: boolean; count: number; amount: number; amountLabel: string };
export type MonthTrend = { key: string; label: string; invoiceAmount: number; invoiceCount: number; proformaCount: number; ratio: number };

export type CustomerReports = {
  categories: CategoryShare[];
  currencies: CurrencyShare[];
  trend: MonthTrend[];
  orderedLines: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function textOf(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (value != null && !isRecord(value) && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
}

function amountOf(row: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = Number(row[key]);
    if (Number.isFinite(value) && value !== 0) {
      return value;
    }
  }
  return 0;
}

function flagOf(value: unknown): boolean | null {
  if (value === true || value === "true" || value === 1 || value === "1") {
    return true;
  }
  if (value === false || value === "false" || value === 0 || value === "0") {
    return false;
  }
  return null;
}

function rial(value: number): string {
  return `${FaNumber(Math.round(value))} ریال`;
}

function timeOf(iso: string): number {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? 0 : time;
}

function dateParts(value: unknown): { iso: string; label: string } {
  const text = String(value || "").trim();
  if (!text || /^(1930|1000)-01-01/.test(text)) {
    return { iso: "", label: "" };
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return { iso: "", label: text };
  }
  return { iso: date.toISOString(), label: date.toLocaleDateString("fa-IR", { timeZone: TEHRAN }) };
}

async function mapLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Didar payment rows have no fixed shape; a row with no status flag at all is a recorded (done) payment. */
function presentPayment(row: Record<string, unknown>, request: PurchaseHistoryItem): CustomerPaymentView | null {
  if (flagOf(row.IsDeleted) || flagOf(row.IsCanceled)) {
    return null;
  }
  const amount = amountOf(row, "Amount", "PaidAmount", "PaymentAmount", "Price", "Value", "TotalAmount");
  const statusText = textOf(row, "StatusTitle", "Status", "State");
  const explicit = flagOf(row.IsDone ?? row.IsPaid ?? row.Done ?? row.IsConfirmed ?? row.IsSettled);
  const done = explicit ?? (statusText ? /done|paid|success|confirm|settle|پرداخت|تسویه|انجام/i.test(statusText) : true);
  const when = dateParts(
    done
      ? row.PaymentDate ?? row.PayDate ?? row.DoneDate ?? row.Date ?? row.RegisterTime ?? row.CreationTime ?? row.DueDate
      : row.DueDate ?? row.PaymentDate ?? row.Date ?? row.RegisterTime
  );

  return {
    id: textOf(row, "Id", "PaymentId"),
    dealId: request.didarDealId,
    dealTitle: request.title,
    dealHref: request.detailPath,
    title: textOf(row, "Title", "Description", "Note") || "واریزی",
    method: textOf(row, "PaymentTypeTitle", "PaymentMethodTitle", "PaymentMethod", "PaymentType", "TypeTitle"),
    reference: textOf(row, "TrackingCode", "ReferenceNumber", "RefNumber", "ChequeNumber", "Serial", "Code"),
    amount,
    amountLabel: amount ? rial(amount) : "—",
    done,
    statusLabel: done ? "واریز شده" : "سررسید نشده",
    date: when.label,
    issuedAt: when.iso,
  };
}

async function dealDocuments(dealId: string): Promise<DidarInvoiceView[]> {
  return CacheRemember(`didar:docs:${dealId.toLowerCase()}`, () =>
    ListDidarDealDocuments(dealId).catch(() => ListDidarDealDocumentsSynced(dealId))
  );
}

export type ProformaSummary = { id: string; code: string; date: string; amountLabel: string; status: string };

/** Issued (not canceled) proformas of each request's Didar deal, for the request cards. */
export async function AttachRequestProformas<T extends { didarDealId?: string }>(
  requests: T[]
): Promise<Array<T & { proformas: ProformaSummary[]; proformaCount: number }>> {
  return Promise.all(
    requests.map(async (request) => {
      const dealId = IsUsableDidarId(String(request.didarDealId || ""));
      const docs = dealId ? await dealDocuments(dealId).catch(() => []) : [];
      const proformas = docs
        .filter((doc) => doc.kind === "proforma" && !doc.canceled)
        .map((doc) => ({ id: doc.id, code: doc.code, date: doc.date, amountLabel: doc.amountLabel, status: doc.status }));
      return { ...request, proformas, proformaCount: proformas.length };
    })
  );
}

async function dealPayments(dealId: string): Promise<Record<string, unknown>[]> {
  return CacheRemember(`didar:payments:${dealId.toLowerCase()}`, () => ListDidarPayments(dealId));
}

function balanceFor(request: PurchaseHistoryItem, invoices: DidarInvoiceView[], payments: CustomerPaymentView[]): DealBalance | null {
  const local = invoices.filter((doc) => !doc.foreign);
  if (!local.length) {
    return null;
  }
  const invoiced = local.reduce((sum, doc) => sum + doc.amount, 0);
  const received = payments.filter((item) => item.done).reduce((sum, item) => sum + item.amount, 0);
  const flaggedPaid = local.every((doc) => doc.paid);
  const paid = flaggedPaid ? Math.max(received, invoiced) : Math.min(received, invoiced);
  const remaining = Math.max(0, invoiced - paid);
  const state: PaymentState = remaining <= 0 ? "paid" : paid > 0 ? "partial" : "unpaid";

  return {
    dealId: request.didarDealId,
    dealTitle: request.title,
    dealHref: request.detailPath,
    invoiceCount: local.length,
    invoiced,
    paid,
    remaining,
    state,
    stateLabel: state === "paid" ? "تسویه شده" : state === "partial" ? "پرداخت ناقص" : "پرداخت نشده",
  };
}

function isOpenRequest(status: string): boolean {
  return !/won|success|lost|reject|deleted/i.test(status);
}

/** Collects the customer's deals with their Didar proformas, invoices and payments (cached per deal for the day). */
export async function LoadCustomerInsights(customerMongoId: string, customerDidarId: string): Promise<CustomerInsights> {
  const rows = await ListPurchaseRequests(customerMongoId, customerDidarId);
  const requests = FormatPurchaseHistoryForApi(rows);
  const withDeals = requests.filter((item) => IsUsableDidarId(item.didarDealId)).slice(0, MAX_DEALS);

  const perDeal = await mapLimit(withDeals, DIDAR_CONCURRENCY, async (request) => {
    const [documents, paymentRows] = await Promise.all([
      dealDocuments(request.didarDealId).catch(() => [] as DidarInvoiceView[]),
      dealPayments(request.didarDealId).catch(() => [] as Record<string, unknown>[]),
    ]);
    const linked = documents.map((doc) => ({
      ...doc,
      dealTitle: request.title,
      dealHref: request.detailPath,
    }));
    const payments = paymentRows
      .map((row) => presentPayment(row, request))
      .filter((item): item is CustomerPaymentView => Boolean(item));
    const invoices = linked.filter((doc) => doc.kind === "invoice" && !doc.canceled);
    return { linked, payments, balance: balanceFor(request, invoices, payments) };
  });

  const documents = perDeal.flatMap((entry) => entry.linked).sort((a, b) => timeOf(b.issuedAt) - timeOf(a.issuedAt));
  const payments = perDeal.flatMap((entry) => entry.payments).sort((a, b) => timeOf(b.issuedAt) - timeOf(a.issuedAt));
  const balances = perDeal
    .map((entry) => entry.balance)
    .filter((item): item is DealBalance => Boolean(item));
  const proformas = documents.filter((doc) => doc.kind === "proforma");
  const invoices = documents.filter((doc) => doc.kind === "invoice");

  return {
    requests,
    proformas,
    invoices,
    payments,
    balances,
    totals: {
      openRequests: requests.filter((item) => isOpenRequest(item.status)).length,
      activeProformas: proformas.filter((doc) => !doc.canceled).length,
      invoiceCount: invoices.filter((doc) => !doc.canceled).length,
      unpaidInvoices: balances.filter((item) => item.state !== "paid").length,
      invoiced: balances.reduce((sum, item) => sum + item.invoiced, 0),
      paid: balances.reduce((sum, item) => sum + item.paid, 0),
      remaining: balances.reduce((sum, item) => sum + item.remaining, 0),
    },
  };
}

function jalaliKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { timeZone: TEHRAN, year: "numeric", month: "numeric" }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return year && month ? `${year}-${String(month).padStart(2, "0")}` : "";
}

/** The last `count` Jalali months, oldest first, so the chart reads right-to-left in time order. */
function recentMonths(count: number): Array<{ key: string; label: string }> {
  const current = jalaliKey(new Date().toISOString());
  let [year, month] = current.split("-").map(Number);
  const months: Array<{ key: string; label: string }> = [];
  for (let index = 0; index < count; index += 1) {
    months.unshift({
      key: `${year}-${String(month).padStart(2, "0")}`,
      label: `${JALALI_MONTHS[month - 1]} ${FaNumber(year).replace(/٬/g, "")}`,
    });
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
  }
  return months;
}

async function orderedCategories(customerMongoId: string): Promise<{ categories: CategoryShare[]; lines: number }> {
  const [rows, placements] = await Promise.all([
    PurchaseRequest.find({ customerMongoId }).select("items status").lean(),
    CatalogPlacementIndex().catch(() => new Map()),
  ]);
  const byTitle = new Map<string, { lines: number; quantity: number }>();
  let lines = 0;
  for (const row of rows) {
    for (const item of row.items || []) {
      const placement = placements.get(String(item.code || "").trim());
      const title = placement?.category || "سایر";
      const entry = byTitle.get(title) || { lines: 0, quantity: 0 };
      entry.lines += 1;
      entry.quantity += Number(item.quantity) || 0;
      byTitle.set(title, entry);
      lines += 1;
    }
  }
  const categories = [...byTitle.entries()]
    .map(([title, entry]) => ({ title, ...entry, share: lines ? Math.round((entry.lines / lines) * 100) : 0 }))
    .sort((a, b) => b.lines - a.lines);
  return { categories, lines };
}

function currencyShares(documents: DidarInvoiceView[]): CurrencyShare[] {
  const byCurrency = new Map<string, CurrencyShare>();
  for (const doc of documents) {
    const key = doc.foreign ? doc.currency : "IRR";
    const entry =
      byCurrency.get(key) ||
      ({ currency: key, label: doc.foreign ? `ارزی (${key})` : "ریالی", foreign: doc.foreign, count: 0, amount: 0, amountLabel: "" } as CurrencyShare);
    entry.count += 1;
    entry.amount += doc.amount;
    byCurrency.set(key, entry);
  }
  return [...byCurrency.values()]
    .map((entry) => ({ ...entry, amountLabel: entry.foreign ? `${FaNumber(entry.amount)} ${entry.currency}` : rial(entry.amount) }))
    .sort((a, b) => Number(a.foreign) - Number(b.foreign) || b.count - a.count);
}

/** Builds category, currency and monthly-trend reports from the same insights the finance pages use. */
export async function BuildCustomerReports(customerMongoId: string, insights: CustomerInsights): Promise<CustomerReports> {
  const invoices = insights.invoices.filter((doc) => !doc.canceled);
  const months = recentMonths(12);
  const trend = new Map(months.map((month) => [month.key, { ...month, invoiceAmount: 0, invoiceCount: 0, proformaCount: 0, ratio: 0 }]));

  for (const doc of [...invoices, ...insights.proformas.filter((item) => !item.canceled)]) {
    const entry = trend.get(jalaliKey(doc.issuedAt));
    if (!entry) {
      continue;
    }
    if (doc.kind === "proforma") {
      entry.proformaCount += 1;
    } else {
      entry.invoiceCount += 1;
      if (!doc.foreign) {
        entry.invoiceAmount += doc.amount;
      }
    }
  }

  const series = [...trend.values()];
  const peak = Math.max(0, ...series.map((entry) => entry.invoiceAmount));
  const { categories, lines } = await orderedCategories(customerMongoId);

  return {
    categories,
    currencies: currencyShares(invoices),
    trend: series.map((entry) => ({ ...entry, ratio: peak ? Math.round((entry.invoiceAmount / peak) * 100) : 0 })),
    orderedLines: lines,
  };
}

export function RialLabel(value: number): string {
  return rial(value);
}
