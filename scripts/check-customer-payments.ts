// Run: npx tsx scripts/check-customer-payments.ts — self-check for Jalali dates and payment form validation.
import assert from "node:assert";
import { ParseJalaliDate, ParsePaymentForm } from "../src/utils/customer-payments";

const iso = (t: string) => ParseJalaliDate(t)?.date.toISOString().slice(0, 10);
assert.equal(iso("1403/01/01"), "2024-03-20");
assert.equal(iso("۱۴۰۵/۰۸/۱۰"), "2026-11-01");
assert.equal(iso("1403/12/30"), "2025-03-20"); // 1403 is a leap year
assert.equal(ParseJalaliDate("1404/12/30"), null); // 1404 is not
assert.equal(ParseJalaliDate("1405/13/01"), null);

const deals = [{ id: "AAA", title: "معامله ۱" }];
const ok = ParsePaymentForm(
  { method: "cheque", amount: "۱۲٬۵۰۰٬۰۰۰", paidAt: "1405/09/01", bank: "ملت", sayadId: "1234567890123456", chequeNumber: "445566", issuerName: "علی", dealId: "aaa" },
  deals
);
assert.deepEqual(ok.errors, {});
assert.equal(ok.doc.amount, 12500000);
const bad = ParsePaymentForm({ method: "deposit", amount: "5", paidAt: "1499/01/01", bank: "x", trackingCode: "ab", dealId: "zzz" }, deals);
assert.deepEqual(Object.keys(bad.errors).sort(), ["amount", "bank", "dealId", "paidAt", "trackingCode"]);
console.log("customer payments: OK");
