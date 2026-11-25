import assert from "node:assert/strict";
import { BuildSqlBalances } from "../src/utils/customer-finance";
import type { SqlInvoice } from "../src/utils/sql-invoices";
import type { PurchaseHistoryItem } from "../src/utils/purchase-request";

const requests = [{ didarDealId: "deal", title: "order", detailPath: "/order" }] as PurchaseHistoryItem[];
const invoice = (values: Partial<SqlInvoice> = {}): SqlInvoice => ({
  id: "1", dealId: "deal", code: "1", date: "1405/06/01", amount: 100,
  quotationNumber: "20", fiscalYear: "1405", issuedAt: null, partyCode: 'party', paidAmount: 0, settled: false, ...values,
});
const balances = BuildSqlBalances(requests, [invoice({paidAmount:100, settled:true, partyCode:'party'}),invoice({paidAmount:100, settled:true, partyCode:'party'})]);
assert.equal(balances.length,1);
assert.equal(balances[0].invoiced,100);
assert.equal(balances[0].paid,null,'Shipping summary must never establish accounting payment');
assert.equal(balances[0].remaining,null);
assert.equal(balances[0].state,'unknown');
assert.ok(balances[0].dealHref.startsWith('/invoices/'));
const accountInvoice=BuildSqlBalances(requests,[invoice({dealId:'',partyCode:'party'})]);
assert.equal(accountInvoice.length,1,'Authorized account invoice need not have a delivery-sheet deal link');
assert.equal(accountInvoice[0].remaining,null);
console.log('PASS: source separation, unknown accounting balance, invoice deduplication, account invoices and detail links');
