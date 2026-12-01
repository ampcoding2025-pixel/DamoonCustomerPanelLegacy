import type { DidarDocumentKind, DidarInvoiceView, ProformaSheetView } from "@/types/didar";
import { DidarInvoice } from "../models/didar-invoice";
import {
  AccountingQuoteId,
  GetDidarAccountingQuote,
  IsUsableDidarId,
  ListDidarAccountingInvoices,
  UpsertDidarDocuments,
} from "./didar";

export type { DidarDocumentKind, DidarInvoiceView } from "@/types/didar";

function faAmount(value: number): string {
  return Number(value || 0).toLocaleString("fa-IR");
}

const KIND_LABEL: Record<DidarDocumentKind, string> = {
  invoice: "فاکتور اصلی",
  proforma: "پیش‌فاکتور",
};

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

const LOCAL_CURRENCY = /^(irr|irt|rial|toman)$|ریال|تومان/i;
const TOMAN_CURRENCY = /^(irt|toman)$|تومان/i;

function currencyOf(row: Record<string, unknown>): string {
  const nested = isRecord(row.Currency) ? textOf(row.Currency, "Code", "Symbol", "Title", "Name") : "";
  const code = textOf(row, "CurrencyCode", "CurrencySymbol", "CurrencyTitle", "CurrencyName") || nested;
  return code ? code.toUpperCase() : "IRR";
}

export function IsLocalCurrency(code: string): boolean {
  return !code || LOCAL_CURRENCY.test(code.trim());
}

function isoDate(value: unknown): string {
  const text = String(value || "").trim();
  if (!text || /^(1930|1000)-01-01/.test(text)) {
    return "";
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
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

function tomanScale(currency: string): number {
  return TOMAN_CURRENCY.test(currency.trim()) ? 10 : 1;
}

function lineItems(row: Record<string, unknown>): DidarInvoiceView["items"] {
  const scale = tomanScale(currencyOf(row));
  return itemRows(row)
    .map((item) => {
      if (!isRecord(item)) {
        return null;
      }
      const product = isRecord(item.Product) ? item.Product : item;
      const title = textOf(product, "Title", "ProductName", "ProductTitle", "ItemTitle", "Name") || "قلم";
      const quantity = numberOf(item, "Quantity", "Count") || 1;
      const total = numberOf(item, "FinalPrice", "Total", "Price", "UnitPrice", "Fee") * scale;
      return { title, quantity, total };
    })
    .filter((item): item is DidarInvoiceView["items"][number] => Boolean(item));
}

function quoteDeadline(row: Record<string, unknown>): Date | null {
  const direct = isoDate(row.ExpireDate ?? row.ExpirationDate ?? row.ValidityDate ?? row.DueDate);
  if (direct) {
    return new Date(direct);
  }
  const days = Number(row.QuoteExpirationDays);
  const issued = isoDate(row.IssueDate ?? row.InvoiceDate ?? row.QuoteDate);
  if (!Number.isFinite(days) || days <= 0 || !issued) {
    return null;
  }
  const date = new Date(issued);
  date.setDate(date.getDate() + days);
  return date;
}

function isExpiredQuote(row: Record<string, unknown>): boolean {
  const deadline = quoteDeadline(row);
  return Boolean(deadline && deadline.getTime() < Date.now());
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

export function PresentDidarInvoice(
  row: Record<string, unknown>,
  extras?: { dealTitle?: string; dealHref?: string }
): DidarInvoiceView {
  const kind = classifyKind(row);
  const rawAmount = numberOf(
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
  const currency = currencyOf(row);
  const foreign = !IsLocalCurrency(currency);
  // The panel shows Rial: a Toman-denominated document is scaled ×10 so totals and balances stay in one unit.
  const amount = rawAmount * tomanScale(currency);
  const issuedRaw = row.IssueDate ?? row.InvoiceDate ?? row.QuoteDate ?? row.RegisterTime ?? row.RegisterDate ?? row.CreationTime ?? row.Date;

  return {
    id: textOf(row, "Id", "id", "ID") || textOf(row, "InvoiceId", "QuoteId"),
    kind,
    kindLabel: KIND_LABEL[kind],
    title,
    code,
    amount,
    amountLabel: amount ? `${faAmount(amount)} ${foreign ? currency : "ریال"}` : "—",
    currency,
    foreign,
    status,
    paid,
    canceled,
    expired: kind === "proforma" && isExpiredQuote(row),
    date: formatDate(issuedRaw),
    issuedAt: isoDate(issuedRaw),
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
  await UpsertDidarDocuments(DidarInvoice, rows, new Date()).catch(() => undefined);
}

// Damoon's own seller details, as printed on the damoon-invoice template; Didar's SellerInfo overrides when filled.
const DAMOON_SELLER = { name: "شرکت طرح و ساخت دامون", registration: "۴۴۳۳۶۷", nationalId: "۱۰۳۲۰۸۹۹۸۴۹" };

function faDigits(value: string): string {
  return value.replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

function faDate(value: unknown): string {
  const text = String(value || "").trim();
  if (!text || /^(1930|1000)-01-01/.test(text)) {
    return "";
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? text : date.toLocaleDateString("fa-IR");
}

/** True when a Didar accounting row is a proforma (quote) rather than an official invoice. */
export function IsDidarProforma(row: Record<string, unknown>): boolean {
  return classifyKind(row) === "proforma";
}

const CLOSED_PROFORMA = /cancel|expired|closed|reject|حذف|لغو|منقضی|باطل|بسته|رد/i;

/** A proforma the customer can still act on: not canceled, expired, or closed in Didar. */
export function IsOpenProforma(doc: Pick<DidarInvoiceView, "kind" | "canceled" | "expired" | "status">): boolean {
  return doc.kind === "proforma" && !doc.canceled && !doc.expired && !CLOSED_PROFORMA.test(doc.status || "");
}

/** Maps a Didar AccountingInvoice/Get quote to the printable proforma sheet. */
export function PresentProformaSheet(
  row: Record<string, unknown>,
  extras: { expertName?: string; expertPhone?: string; dealTitle?: string; dealHref?: string } = {}
): Omit<ProformaSheetView, "decision"> {
  const seller = isRecord(row.SellerInfo) ? row.SellerInfo : {};
  const buyer = isRecord(row.BuyerInfo) ? row.BuyerInfo : {};
  const currency = currencyOf(row);
  const scale = tomanScale(currency);
  const money = (value: number) => (value ? faAmount(value * scale) : "");
  const days = numberOf(row, "QuoteExpirationDays") || numberOf(seller, "QuoteExpirationDays");

  const items = itemRows(row)
    .filter(isRecord)
    .map((item, index) => {
      const quantity = numberOf(item, "Quantity", "Count") || 1;
      const unitPrice = numberOf(item, "UnitPrice", "Fee");
      const variant = textOf(item, "VariantTitle");
      const title = textOf(item, "Title", "ProductName", "ProductTitle", "Name") || "قلم";
      return {
        row: Number(item.Index) > 0 ? Number(item.Index) : index + 1,
        code: textOf(item, "ProductCode", "VariantCode", "Code"),
        title: variant && !title.includes(variant) ? `${title} - ${variant}` : title,
        quantity: quantity.toLocaleString("fa-IR"),
        unit: textOf(item, "Unit", "UnitTitle"),
        unitPrice: money(unitPrice),
        total: money(numberOf(item, "FinalPrice", "PriceAfterDiscount", "Price") || unitPrice * quantity),
      };
    })
    .sort((a, b) => a.row - b.row);

  return {
    id: textOf(row, "Id", "id", "ID"),
    number: faDigits(textOf(row, "QuoteFormattedNumber", "QuoteNumber", "InvoiceFormattedNumber", "Code", "Number")),
    issueDate: faDate(row.IssueDate ?? row.QuoteDate ?? row.CreatedOn ?? row.RegisterTime),
    validity: days > 0 ? `${days.toLocaleString("fa-IR")} روز` : expireFrom(row),
    currencyLabel: IsLocalCurrency(currency) ? "ریال" : currency,
    canceled: row.IsCanceled === true || row.IsDeleted === true,
    seller: {
      name: textOf(seller, "SellerName") || DAMOON_SELLER.name,
      registration: DAMOON_SELLER.registration,
      nationalId: faDigits(textOf(seller, "SellerNationalCode")) || DAMOON_SELLER.nationalId,
    },
    buyer: {
      name: textOf(buyer, "BuyerName", "BuyerTitle") || textOf(row, "BuyerName"),
      registration: faDigits(textOf(buyer, "BuyerRegistrationNumber")),
      nationalId: faDigits(textOf(buyer, "BuyerNationalID", "BuyerNationalCode")),
    },
    expert: { name: extras.expertName || "", phone: faDigits(extras.expertPhone || "") },
    items,
    totals: {
      subtotal: money(numberOf(row, "TotalPriceAfterDiscount", "TotalPrice", "Price")),
      tax: money(numberOf(row, "TotalTaxPrice", "Tax")),
      final: money(numberOf(row, "TotalFinalPrice", "FinalAdjustmentPrice", "FinalPrice")),
    },
    notes: [textOf(seller, "QuoteConditions"), textOf(row, "Description")].filter(Boolean).join("\n"),
    dealTitle: extras.dealTitle || textOf(isRecord(row.Deal) ? row.Deal : {}, "Title"),
    dealHref: extras.dealHref || "",
  };
}

export function InvoiceKindClass(kind: string): string {
  if (kind === "proforma") {
    return "bg-amber-50 text-amber-800";
  }
  return "bg-brand-soft text-brand";
}

async function hydrateQuotes(list: Record<string, unknown>[], dealId: string): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (const item of list.slice(0, 30)) {
    const quoteId = AccountingQuoteId(item.Id ?? item.id ?? item.ID ?? item.QuoteId ?? item.InvoiceId);
    let detail: Record<string, unknown> | null = null;
    if (quoteId) {
      try {
        detail = await GetDidarAccountingQuote(quoteId);
      } catch {
        detail = null;
      }
    }
    const merged = { ...item, ...(detail || {}) };
    const kind = classifyKind(merged);
    rows.push({
      ...merged,
      Id: String(quoteId || item.Id || ""),
      DealId: IsUsableDidarId(merged.DealId) || dealId,
      documentKind: kind,
    });
  }
  return uniqueRows(rows.filter((row) => row.Id));
}

export async function ListDidarDealDocuments(
  dealId: string,
  deal?: Record<string, unknown> | null
): Promise<DidarInvoiceView[]> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return [];
  }

  // A failed fetch (e.g. rejected API key) must not wipe the stored copies below; serve those instead.
  const list = await ListDidarAccountingInvoices(id, String(deal?.BizDomainId || "")).catch(() => null);
  if (!list) {
    return ListDidarDealDocumentsSynced(id);
  }
  const next = await hydrateQuotes(list, id);
  await DidarInvoice.deleteMany({ DealId: id }).catch(() => undefined);
  await persist(next);
  return next.map((row) => PresentDidarInvoice(row));
}

export async function ListDidarDealDocumentsSynced(dealId: string): Promise<DidarInvoiceView[]> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return [];
  }

  const rows = await DidarInvoice.find({ DealId: id }).sort({ updatedAt: -1 }).limit(30).lean();
  return rows.map((row) => PresentDidarInvoice(row as Record<string, unknown>));
}
