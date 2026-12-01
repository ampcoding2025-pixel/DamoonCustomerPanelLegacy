import type { DidarInvoiceView } from "@/types/didar";
import type { SqlInvoice } from "./sql-invoices";
import type { PurchaseHistoryItem } from "./purchase-request";

export type PaymentState = "paid" | "partial" | "unpaid" | "unknown";
export type DealBalance = {
  dealId: string; dealTitle: string; dealHref: string;
  invoiceCount: number; invoiced: number;
  paid: number | null; remaining: number | null; credit: number;
  state: PaymentState; stateLabel: string;
  fiscalYear: string;
};

export function InvoiceYearOptions(years: Iterable<unknown>): string[] {
  const unique = new Set<string>();
  for (const year of years) {
    const value = String(year ?? "").trim();
    if (/^\d{4}$/.test(value)) {
      unique.add(value);
    }
  }
  return [...unique].sort((left, right) => Number(right) - Number(left));
}

export function SelectedInvoiceYear(value: unknown, years: string[]): string {
  const year = String(value || "").trim();
  return years.includes(year) ? year : "";
}

/** Sepidar invoice as a customer card. Payment fields stay unknown until a ledger source exists. */
export function PresentSqlInvoiceCard(doc: SqlInvoice): DidarInvoiceView {
  return {
    id: doc.id,
    kind: "invoice",
    kindLabel: "فاکتور",
    title: `فاکتور ${doc.code}`,
    code: doc.code,
    amount: doc.amount,
    amountLabel: `${Math.round(doc.amount).toLocaleString("fa-IR")} ریال`,
    currency: "IRR",
    foreign: false,
    status: "صادر شده؛ وضعیت پرداخت نامشخص",
    paid: false,
    canceled: false,
    date: doc.date,
    issuedAt: doc.issuedAt ? new Date(doc.issuedAt).toISOString() : "",
    expireDate: "",
    buyerName: "",
    note: "",
    link: `/invoices/${encodeURIComponent(doc.id)}`,
    dealId: doc.dealId,
    dealTitle: "",
    dealHref: "",
    items: [],
    fiscalYear: String(doc.fiscalYear ?? "").trim(),
  };
}

/** Invoice totals are Sepidar data; delivery-sheet payments cannot establish accounting settlement. */
export function BuildSqlBalances(requests: PurchaseHistoryItem[], invoices: SqlInvoice[]): DealBalance[] {
  return [...new Map(invoices.map(invoice => [invoice.id, invoice])).values()].map(invoice => {
    const order = requests.find(request => request.didarDealId.toLowerCase() === invoice.dealId.toLowerCase());
    return {
      dealId: invoice.dealId,
      dealTitle: invoice.code + (order ? ' - ' + order.title : ''),
      dealHref: '/invoices/' + encodeURIComponent(invoice.id),
      invoiceCount: 1, invoiced: invoice.amount, paid: null, remaining: null, credit: 0,
      state: 'unknown', stateLabel: 'وضعیت پرداخت در دسترس نیست',
      fiscalYear: String(invoice.fiscalYear ?? "").trim(),
    };
  });
}
