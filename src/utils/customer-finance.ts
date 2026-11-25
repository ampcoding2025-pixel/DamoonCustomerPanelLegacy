import type { SqlInvoice } from "./sql-invoices";
import type { PurchaseHistoryItem } from "./purchase-request";

export type PaymentState = "paid" | "partial" | "unpaid" | "unknown";
export type DealBalance = {
  dealId: string; dealTitle: string; dealHref: string;
  invoiceCount: number; invoiced: number;
  paid: number | null; remaining: number | null; credit: number;
  state: PaymentState; stateLabel: string;
};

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
    };
  });
}
