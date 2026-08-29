import { DidarInvoice } from "../models/didar-invoice";
import { PurchaseRequest } from "../models/purchase-request";
import {
  accountingQuoteId,
  getDidarAccountingQuote,
  isUsableDidarId,
  listDidarAccountingInvoices,
  searchDidarDealsByContact,
  upsertDidarDocuments,
} from "./didar";

function faAmount(value: number): string {
  return Number(value || 0).toLocaleString("fa-IR");
}

export type DidarDocumentKind = "invoice" | "proforma";

export type DidarInvoiceView = {
  id: string;
  kind: DidarDocumentKind;
  kindLabel: string;
  title: string;
  code: string;
  amount: number;
  amountLabel: string;
  status: string;
  paid: boolean;
  date: string;
  expireDate: string;
  buyerName: string;
  note: string;
  link: string;
  dealId: string;
  dealTitle: string;
  dealHref: string;
  items: Array<{ title: string; quantity: number; total: number }>;
};

const KIND_LABEL: Record<DidarDocumentKind, string> = {
  invoice: "فاکتور اصلی",
  proforma: "پیش‌فاکتور",
};

const CACHE_TTL_MS = 45_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function textOf(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (value != null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
}

function numberOf(row: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = Number(row[key]);
    if (Number.isFinite(value) && value !== 0) {
      return value;
    }
  }
  for (const key of keys) {
    const value = Number(row[key]);
    if (Number.isFinite(value)) {
      return value;
    }
  }
  return 0;
}

function nestedName(value: unknown): string {
  if (!isRecord(value)) {
    return "";
  }
  return textOf(value, "DisplayName", "CompanyName", "Title", "Name", "FullName");
}

function isPaidFlag(row: Record<string, unknown>): boolean {
  const value = row.IsPaid ?? row.Paid ?? row.IsConfirmed ?? row.IsSettled;
  if (value === true || value === "true" || value === 1 || value === "1") {
    return true;
  }
  const remaining = Number(row.RemainingAmount ?? row.RemainPrice ?? row.Balance);
  return Number.isFinite(remaining) && remaining === 0 && numberOf(row, "Price", "FinalPrice", "TotalPrice") > 0;
}

function classifyKind(row: Record<string, unknown>): DidarDocumentKind {
  const tagged = String(row.documentKind || "").trim();
  if (tagged === "invoice" || tagged === "proforma") {
    return tagged;
  }

  const invoiceType = textOf(row, "InvoiceType", "Type", "QuoteType", "DocumentType");
  if (/quote|proforma|preinvoice/i.test(invoiceType)) {
    return "proforma";
  }
  if (/invoice|official|factor/i.test(invoiceType)) {
    return "invoice";
  }

  const blob = `${invoiceType} ${textOf(row, "Title", "Name", "Kind")}`.toLowerCase();
  if (row.IsProforma === true || row.IsQuote === true || /پیش\s*فاکتور|پیشفاکتور/.test(blob)) {
    return "proforma";
  }
  if (row.IsInvoice === true || row.IsOfficial === true || /فاکتور/.test(blob)) {
    return "invoice";
  }
  return textOf(row, "InvoiceFormattedNumber", "InvoiceNumber") ? "invoice" : "proforma";
}

function formatDate(value: unknown): string {
  const text = String(value || "").trim();
  if (!text || /^(1930|1000)-01-01/.test(text)) {
    return "";
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return text;
  }
  return date.toLocaleString("fa-IR");
}

function itemRows(row: Record<string, unknown>): unknown[] {
  for (const key of ["Items", "Products", "QuoteItems", "InvoiceItems", "Details", "Lines", "AccountingInvoiceItems"]) {
    if (Array.isArray(row[key])) {
      return row[key] as unknown[];
    }
  }
  return [];
}

function lineItems(row: Record<string, unknown>): DidarInvoiceView["items"] {
  return itemRows(row)
    .map((item) => {
      if (!isRecord(item)) {
        return null;
      }
      const product = isRecord(item.Product) ? item.Product : item;
      const title = textOf(product, "Title", "ProductName", "ProductTitle", "ItemTitle", "Name") || "قلم";
      const quantity = numberOf(item, "Quantity", "Count") || 1;
      const total = numberOf(item, "FinalPrice", "Total", "Price", "UnitPrice", "Fee");
      return { title, quantity, total };
    })
    .filter((item): item is DidarInvoiceView["items"][number] => Boolean(item));
}

function expireFrom(row: Record<string, unknown>): string {
  const direct = formatDate(row.ExpireDate ?? row.ExpirationDate ?? row.ValidityDate ?? row.DueDate);
  if (direct) {
    return direct;
  }
  const days = Number(row.QuoteExpirationDays);
  const issued = String(row.IssueDate ?? row.InvoiceDate ?? row.QuoteDate ?? "").trim();
  if (!Number.isFinite(days) || days <= 0 || !issued) {
    return "";
  }
  const date = new Date(issued);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  date.setDate(date.getDate() + days);
  return formatDate(date.toISOString());
}

function publicLink(row: Record<string, unknown>): string {
  const raw = textOf(row, "AppExternalViewUrl", "PaymentShortLink", "PrintUrl", "PdfUrl", "ShareUrl", "PublicUrl", "ShortLink", "Url");
  return raw.replace(/^http:\/\/app\.didar\.me/i, "https://app.didar.me");
}

export function presentDidarInvoice(
  row: Record<string, unknown>,
  extras?: { dealTitle?: string; dealHref?: string }
): DidarInvoiceView {
  const kind = classifyKind(row);
  const amount = numberOf(
    row,
    "TotalFinalPrice",
    "FinalAdjustmentPrice",
    "FinalPrice",
    "TotalPriceAfterDiscount",
    "TotalPrice",
    "PayablePrice",
    "GrandTotal",
    "Price",
    "Amount",
    "Total",
    "NetAmount",
    "SumPrice"
  );
  const deal = isRecord(row.Deal) ? row.Deal : {};
  const buyer = isRecord(row.BuyerInfo) ? row.BuyerInfo : {};
  const paid = isPaidFlag(row) || isPaidFlag(deal);
  const canceled = row.IsCanceled === true || row.IsDeleted === true;
  const statusText = textOf(row, "StatusTitle", "StateTitle", "Status");
  const code = textOf(row, "InvoiceFormattedNumber", "QuoteFormattedNumber", "InvoiceNumber", "QuoteNumber", "Code", "Number", "Serial");
  const title =
    textOf(row, "Title", "Name") ||
    textOf(deal, "Title") ||
    extras?.dealTitle ||
    (code ? `${KIND_LABEL[kind]} ${code}` : KIND_LABEL[kind]);
  const status = canceled ? "لغو شده" : paid ? "پرداخت شده" : statusText && !/pending|0/i.test(statusText) ? statusText : "صادرشده";

  return {
    id: textOf(row, "Id", "id", "ID") || textOf(row, "InvoiceId", "QuoteId"),
    kind,
    kindLabel: KIND_LABEL[kind],
    title,
    code,
    amount,
    amountLabel: amount ? `${faAmount(amount)} تومان` : "—",
    status,
    paid,
    date: formatDate(row.IssueDate ?? row.InvoiceDate ?? row.QuoteDate ?? row.RegisterTime ?? row.RegisterDate ?? row.CreationTime ?? row.Date),
    expireDate: expireFrom(row),
    buyerName:
      textOf(buyer, "BuyerName", "BuyerTitle") ||
      textOf(row, "BuyerName", "PersonName", "ContactName", "CustomerName") ||
      nestedName(row.Person) ||
      nestedName(row.Contact) ||
      nestedName(row.Buyer) ||
      nestedName(row.Customer),
    note: textOf(row, "Description"),
    link: publicLink(row),
    dealId: textOf(row, "DealId") || textOf(deal, "Id"),
    dealTitle: extras?.dealTitle || textOf(deal, "Title") || textOf(row, "DealTitle"),
    dealHref: extras?.dealHref || "",
    items: lineItems(row),
  };
}

function uniqueRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  const seen = new Set<string>();
  const unique: Record<string, unknown>[] = [];
  for (const row of rows) {
    const id = String(row.Id || "").trim();
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    unique.push(row);
  }
  return unique;
}

async function persist(rows: Record<string, unknown>[]): Promise<void> {
  if (!rows.length) {
    return;
  }
  await upsertDidarDocuments(DidarInvoice, rows, new Date()).catch(() => undefined);
}

export function invoiceKindClass(kind: string): string {
  if (kind === "proforma") {
    return "bg-amber-50 text-amber-800";
  }
  return "bg-emerald-50 text-emerald-700";
}

async function hydrateQuotes(list: Record<string, unknown>[], dealId: string): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (const item of list.slice(0, 30)) {
    const quoteId = accountingQuoteId(item.Id ?? item.id ?? item.ID ?? item.QuoteId ?? item.InvoiceId);
    let detail: Record<string, unknown> | null = null;
    if (quoteId) {
      try {
        detail = await getDidarAccountingQuote(quoteId);
      } catch {
        detail = null;
      }
    }
    const merged = { ...item, ...(detail || {}) };
    const kind = classifyKind(merged);
    rows.push({
      ...merged,
      Id: String(quoteId || item.Id || ""),
      DealId: isUsableDidarId(merged.DealId) || dealId,
      documentKind: kind,
    });
  }
  return uniqueRows(rows.filter((row) => row.Id));
}

export async function listDidarDealDocuments(
  dealId: string,
  deal?: Record<string, unknown> | null
): Promise<DidarInvoiceView[]> {
  const id = isUsableDidarId(dealId);
  if (!id) {
    return [];
  }

  const fresh = await DidarInvoice.find({
    DealId: id,
    documentKind: { $in: ["invoice", "proforma"] },
    syncedAt: { $gte: new Date(Date.now() - CACHE_TTL_MS) },
  })
    .lean()
    .catch(() => []);

  let rows: Record<string, unknown>[] = [];
  if (Array.isArray(fresh) && fresh.length) {
    rows = fresh as Record<string, unknown>[];
  } else {
    const list = await listDidarAccountingInvoices(id, String(deal?.BizDomainId || "")).catch(() => []);
    rows = await hydrateQuotes(list, id);
    await DidarInvoice.deleteMany({ DealId: id }).catch(() => undefined);
    await persist(rows);
  }

  return rows.map((row) => presentDidarInvoice(row));
}

export async function listCustomerInvoices(
  customerMongoId: string,
  customerDidarId: string
): Promise<DidarInvoiceView[]> {
  const requests = await PurchaseRequest.find({ customerMongoId })
    .select("didarDealId title")
    .lean();
  const hrefByDeal = new Map<string, { href: string; title: string }>();
  const dealIds: string[] = [];

  for (const row of requests) {
    const dealId = isUsableDidarId((row as { didarDealId?: unknown }).didarDealId);
    if (!dealId) {
      continue;
    }
    const key = dealId.toLowerCase();
    if (!hrefByDeal.has(key)) {
      dealIds.push(dealId);
    }
    hrefByDeal.set(key, {
      href: `/purchase-requests/${String((row as { _id?: unknown })._id || "")}`,
      title: String((row as { title?: unknown }).title || "").trim(),
    });
  }

  if (isUsableDidarId(customerDidarId)) {
    try {
      const deals = await searchDidarDealsByContact(customerDidarId);
      for (const deal of deals.slice(0, 20)) {
        const dealId = isUsableDidarId(deal.Id ?? deal.id);
        if (!dealId) {
          continue;
        }
        const key = dealId.toLowerCase();
        if (!hrefByDeal.has(key)) {
          dealIds.push(dealId);
          hrefByDeal.set(key, { href: "", title: String(deal.Title || "").trim() });
        }
      }
    } catch {
      /* keep local deal ids */
    }
  }

  const views: DidarInvoiceView[] = [];
  for (const dealId of dealIds.slice(0, 20)) {
    const extra = hrefByDeal.get(dealId.toLowerCase());
    const rows = await listDidarDealDocuments(dealId);
    for (const row of rows) {
      views.push({
        ...row,
        dealTitle: extra?.title || row.dealTitle,
        dealHref: extra?.href || row.dealHref,
      });
    }
  }

  return views;
}
