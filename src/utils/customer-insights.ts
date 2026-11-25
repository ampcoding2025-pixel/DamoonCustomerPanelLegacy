import { CacheRemember } from "./cache";
import { IsUsableDidarId } from "./didar";
import { ListDidarDealDocuments, ListDidarDealDocumentsSynced, type DidarInvoiceView } from "./didar-invoice";
import { CatalogPlacementIndex } from "./product-catalog";
import { FaNumber, FormatPurchaseHistoryForApi, ListPurchaseRequests, LoadPanelCustomer, type PurchaseHistoryItem } from "./purchase-request";
import { LoadCustomerSqlInvoices, LoadSqlInvoiceItems, type SqlInvoiceItem } from "./sql-invoices";
import { BuildSqlBalances, type DealBalance } from "./customer-finance";
import { ParseJalaliDate } from "./customer-payments";
export type { DealBalance, PaymentState } from "./customer-finance";

/** Only proformas use the recent-deal limit; SQL invoices and balances cover all authorized orders. */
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

export type CustomerInsights = {
  requests: PurchaseHistoryItem[];
  proformas: DidarInvoiceView[];
  invoices: DidarInvoiceView[];
  payments: CustomerPaymentView[];
  balances: DealBalance[];
  invoiceItems: SqlInvoiceItem[];
  totals: {
    openRequests: number;
    activeProformas: number;
    invoiceCount: number;
    unpaidInvoices: number;
    invoiced: number;
    paid: number | null;
    remaining: number | null;
    credit: number;
    unknownBalances: number;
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

function rial(value: number): string {
  return `${FaNumber(Math.round(value))} ریال`;
}

function timeOf(iso: string): number {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? 0 : time;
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

function isOpenRequest(status: string): boolean {
  return !/won|success|lost|reject|deleted/i.test(status);
}

/** SQL invoices cover all authorized deals; Didar supplies proformas separately. SQL failures propagate instead of showing zero debt. */
export async function LoadCustomerInsights(customerMongoId: string, customerDidarId: string): Promise<CustomerInsights> {
  const rows = await ListPurchaseRequests(customerMongoId, customerDidarId);
  const requests = FormatPurchaseHistoryForApi(rows);
  const withDeals = requests.filter((item) => IsUsableDidarId(item.didarDealId)).slice(0, MAX_DEALS);

  const customer = await LoadPanelCustomer(customerMongoId);
  const sqlInvoices = await LoadCustomerSqlInvoices(requests.map(request => request.didarDealId), String(customer?.CompanyId || ""));
  const invoiceItems = await LoadSqlInvoiceItems(sqlInvoices);
  const perDeal = await mapLimit(withDeals, DIDAR_CONCURRENCY, async (request) => {
    const documents = await dealDocuments(request.didarDealId).catch(() => [] as DidarInvoiceView[]);
    return documents.filter(doc => doc.kind === "proforma").map((doc) => ({
      ...doc,
      dealTitle: request.title,
      dealHref: request.detailPath,
    }));
  });
  const proformas = perDeal.flat().sort((a, b) => timeOf(b.issuedAt) - timeOf(a.issuedAt));
  const balances = BuildSqlBalances(requests, sqlInvoices);
  const invoices: DidarInvoiceView[] = sqlInvoices.map(doc => {
    const request = requests.find(request => request.didarDealId.toLowerCase() === doc.dealId.toLowerCase());
    return {
      id: doc.id, kind: "invoice", kindLabel: "فاکتور سپیدار", title: `فاکتور ${doc.code}`, code: doc.code,
      amount: doc.amount, amountLabel: rial(doc.amount), currency: "IRR", foreign: false,
      status: "صادر شده؛ وضعیت پرداخت نامشخص", paid: false, canceled: false,
      date: doc.date, issuedAt: doc.issuedAt ? new Date(doc.issuedAt).toISOString() : ParseJalaliDate(doc.date)?.date.toISOString() || "",
      expireDate: "", buyerName: "", note: "", link: `/invoices/${encodeURIComponent(doc.id)}`, dealId: doc.dealId,
      dealTitle: request?.title || "", dealHref: request?.detailPath || "",
      items: invoiceItems.filter(item => item.invoiceId === doc.id).map(item => ({ title: item.title, quantity: item.quantity, total: item.total })),
    };
  });
  const payments: CustomerPaymentView[] = balances.filter(balance => balance.paid != null && balance.paid + balance.credit > 0).map(balance => ({
    id: `sql-summary:${balance.dealId}`, dealId: balance.dealId, dealTitle: balance.dealTitle, dealHref: balance.dealHref,
    title: "خلاصه پرداخت ثبت‌شده سفارش", method: "خلاصه سفارش", reference: "",
    amount: balance.paid! + balance.credit, amountLabel: rial(balance.paid! + balance.credit),
    done: true, statusLabel: balance.stateLabel, date: "", issuedAt: "",
  }));
  const unknownBalances = balances.filter(balance => balance.state === "unknown").length;

  return {
    requests,
    proformas,
    invoices,
    payments,
    balances,
    invoiceItems,
    totals: {
      openRequests: requests.filter((item) => isOpenRequest(item.status)).length,
      activeProformas: proformas.filter((doc) => !doc.canceled).length,
      invoiceCount: invoices.filter((doc) => !doc.canceled).length,
      unpaidInvoices: balances.filter((item) => item.state === "partial" || item.state === "unpaid").reduce((sum, item) => sum + item.invoiceCount, 0),
      invoiced: balances.reduce((sum, item) => sum + item.invoiced, 0),
      paid: unknownBalances ? null : balances.reduce((sum, item) => sum + (item.paid ?? 0), 0),
      remaining: unknownBalances ? null : balances.reduce((sum, item) => sum + (item.remaining ?? 0), 0),
      credit: balances.reduce((sum, item) => sum + item.credit, 0),
      unknownBalances,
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

async function orderedCategories(items: SqlInvoiceItem[]): Promise<{ categories: CategoryShare[]; lines: number }> {
  const placements = await CatalogPlacementIndex();
  const byTitle = new Map<string, { lines: number; quantity: number }>();
  let lines = 0;
  for (const item of items) {
      const placement = placements.get(String(item.code || "").trim());
      const title = placement?.category || "سایر";
      const entry = byTitle.get(title) || { lines: 0, quantity: 0 };
      entry.lines += 1;
      entry.quantity += Number(item.quantity) || 0;
      byTitle.set(title, entry);
      lines += 1;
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
  const { categories, lines } = await orderedCategories(insights.invoiceItems);

  return {
    categories,
    currencies: currencyShares(invoices),
    trend: series.map((entry) => ({ ...entry, ratio: peak ? Math.round((entry.invoiceAmount / peak) * 100) : 0 })),
    orderedLines: lines,
  };
}

export function RialLabel(value: number | null): string {
  return value == null ? "نامشخص" : rial(value);
}
