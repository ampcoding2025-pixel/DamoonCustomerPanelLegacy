import mongoose from "mongoose";
import { CustomerPayment, PAYMENT_METHODS, PAYMENT_STATUSES } from "../models/customer-payment";
import { HttpError } from "./http-error";
import { ToEnglishDigits } from "./password";

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = { cheque: "چک", deposit: "فیش واریز بانکی" };
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = { pending: "در انتظار بررسی", verified: "تأیید شده", rejected: "رد شده" };
export const PAYMENT_STATUS_CLASS: Record<PaymentStatus, string> = {
  pending: "bg-amber-50 text-amber-800",
  verified: "bg-emerald-50 text-emerald-700",
  rejected: "bg-red-50 text-red-700",
};

export const IRAN_BANKS = [
  "ملی", "ملت", "صادرات", "تجارت", "سپه", "کشاورزی", "مسکن", "رفاه کارگران", "پاسارگاد", "پارسیان", "سامان",
  "اقتصاد نوین", "سینا", "شهر", "دی", "آینده", "کارآفرین", "سرمایه", "خاورمیانه", "توسعه تعاون", "پست بانک",
  "قرض‌الحسنه رسالت", "قرض‌الحسنه مهر ایران", "گردشگری", "ایران زمین", "صنعت و معدن", "توسعه صادرات", "سایر",
] as const;

const MAX_AMOUNT = 1e13;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Jalali → Gregorian (jalaali algorithm). Returns null for out-of-range input. */
export function JalaliToDate(jy: number, jm: number, jd: number): Date | null {
  if (!Number.isInteger(jy) || !Number.isInteger(jm) || !Number.isInteger(jd) || jm < 1 || jm > 12 || jd < 1 || jd > 31) {
    return null;
  }
  let days = -355668 + 365 * (jy + 1595) + Math.floor((jy + 1595) / 33) * 8 + Math.floor((((jy + 1595) % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  while (gm < 12 && gd > monthDays[gm]) {
    gd -= monthDays[gm];
    gm++;
  }
  const date = new Date(Date.UTC(gy, gm, gd, 8, 30)); // 12:00 Tehran
  // Round-trip through the Persian calendar rejects impossible days such as 1404/12/30.
  const back = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", { year: "numeric", month: "numeric", day: "numeric", timeZone: "Asia/Tehran" })
    .formatToParts(date)
    .reduce<Record<string, number>>((acc, part) => (part.type === "literal" ? acc : { ...acc, [part.type]: Number(part.value) }), {});
  return back.year === jy && back.month === jm && back.day === jd ? date : null;
}

/** Parses "1405/08/10" (Persian or Latin digits, / or -) into a Date. */
export function ParseJalaliDate(text: unknown): { date: Date; label: string } | null {
  const match = ToEnglishDigits(String(text ?? "")).trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!match) {
    return null;
  }
  const [jy, jm, jd] = match.slice(1).map(Number);
  const date = JalaliToDate(jy, jm, jd);
  return date ? { date, label: `${jy}/${String(jm).padStart(2, "0")}/${String(jd).padStart(2, "0")}` } : null;
}

function field(body: Record<string, unknown>, key: string, max = 120): string {
  return String(body[key] ?? "").trim().slice(0, max);
}

function digits(body: Record<string, unknown>, key: string): string {
  return ToEnglishDigits(field(body, key, 40)).replace(/[\s,٬-]/g, "");
}

export type PaymentFormErrors = Record<string, string>;

/** Validates the customer form; returns field errors so the form can show them next to each input. */
export function ParsePaymentForm(body: Record<string, unknown>, dealOptions: Array<{ id: string; title: string }>) {
  const errors: PaymentFormErrors = {};
  const method = field(body, "method") as PaymentMethod;
  if (!PAYMENT_METHODS.includes(method)) {
    errors.method = "لطفاً روش پرداخت را انتخاب کنید.";
  }

  const amount = Number(digits(body, "amount"));
  if (!Number.isInteger(amount) || amount < 10000 || amount > MAX_AMOUNT) {
    errors.amount = "لطفاً مبلغ را به ریال و دست‌کم ۱۰٬۰۰۰ ریال وارد کنید.";
  }

  const date = ParseJalaliDate(body.paidAt);
  if (!date) {
    errors.paidAt = "لطفاً تاریخ را به شکل ۱۴۰۵/۰۸/۱۰ وارد کنید.";
  } else if (method === "deposit" && date.date.getTime() > Date.now() + DAY_MS) {
    errors.paidAt = "تاریخ واریز نمی‌تواند در آینده باشد.";
  }

  const bank = field(body, "bank", 40);
  if (!(IRAN_BANKS as readonly string[]).includes(bank)) {
    errors.bank = "لطفاً بانک را از فهرست انتخاب کنید.";
  }

  const dealId = field(body, "dealId", 64);
  const deal = dealId ? dealOptions.find((item) => item.id.toLowerCase() === dealId.toLowerCase()) : undefined;
  if (dealId && !deal) {
    errors.dealId = "سفارش انتخاب‌شده معتبر نیست.";
  }

  const doc: Record<string, unknown> = {
    method,
    amount,
    paidAt: date?.date,
    paidAtLabel: date?.label || "",
    bank,
    dealId: deal?.id || "",
    dealTitle: deal?.title || "",
    note: field(body, "note", 500),
  };

  if (method === "deposit") {
    doc.trackingCode = digits(body, "trackingCode");
    doc.depositorName = field(body, "depositorName", 80);
    if (!/^\d{4,30}$/.test(String(doc.trackingCode))) {
      errors.trackingCode = "لطفاً شماره پیگیری یا شماره مرجع فیش را فقط به صورت عدد وارد کنید.";
    }
  } else if (method === "cheque") {
    doc.sayadId = digits(body, "sayadId");
    doc.chequeNumber = digits(body, "chequeNumber");
    doc.branch = field(body, "branch", 80);
    doc.issuerName = field(body, "issuerName", 80);
    if (!/^\d{16}$/.test(String(doc.sayadId))) {
      errors.sayadId = "لطفاً شناسه صیادی ۱۶ رقمی چک را وارد کنید.";
    }
    if (!/^\d{4,20}$/.test(String(doc.chequeNumber))) {
      errors.chequeNumber = "لطفاً شماره سریال چک را وارد کنید.";
    }
    if (!doc.issuerName) {
      errors.issuerName = "لطفاً نام صاحب حساب چک را وارد کنید.";
    }
  }

  return { doc, errors };
}

export async function SubmitCustomerPayment(
  customer: { mongoId: string; didarId: string; name: string },
  body: Record<string, unknown>,
  dealOptions: Array<{ id: string; title: string }>
) {
  const { doc, errors } = ParsePaymentForm(body, dealOptions);
  if (Object.keys(errors).length) {
    return { ok: false as const, errors };
  }

  // The same receipt / cheque must not be counted twice unless staff rejected the earlier one.
  const duplicateKey = doc.method === "deposit" ? { trackingCode: doc.trackingCode, bank: doc.bank } : { sayadId: doc.sayadId };
  const duplicate = await CustomerPayment.exists({ ...duplicateKey, method: doc.method, status: { $ne: "rejected" } } as Record<string, unknown>);
  if (duplicate) {
    const key = doc.method === "deposit" ? "trackingCode" : "sayadId";
    return { ok: false as const, errors: { [key]: "این پرداخت قبلاً ثبت شده و در حال بررسی است یا تأیید شده است." } };
  }

  const created = await CustomerPayment.create({
    ...doc,
    customerMongoId: customer.mongoId,
    customerDidarId: customer.didarId,
    customerName: customer.name,
    status: "pending",
  });
  return { ok: true as const, id: String(created._id) };
}

export type PaymentView = ReturnType<typeof PresentPayment>;

export function PresentPayment(row: Record<string, unknown>) {
  const method = String(row.method) as PaymentMethod;
  const status = (PAYMENT_STATUSES as readonly string[]).includes(String(row.status)) ? (String(row.status) as PaymentStatus) : "pending";
  const fa = (value: unknown) => ToFaDigits(String(value ?? ""));
  const reviewedAt = row.reviewedAt ? new Date(String(row.reviewedAt)) : null;
  const details =
    method === "cheque"
      ? [
          ["شناسه صیادی", fa(row.sayadId)],
          ["سریال چک", fa(row.chequeNumber)],
          ["صاحب حساب", String(row.issuerName || "")],
          ["شعبه", String(row.branch || "")],
        ]
      : [
          ["شماره پیگیری", fa(row.trackingCode)],
          ["واریزکننده", String(row.depositorName || "")],
        ];
  return {
    id: String(row._id || ""),
    method,
    methodLabel: PAYMENT_METHOD_LABEL[method] || "—",
    amountLabel: `${Number(row.amount || 0).toLocaleString("fa-IR")} ریال`,
    dateLabel: fa(row.paidAtLabel),
    dateTitle: method === "cheque" ? "تاریخ سررسید" : "تاریخ واریز",
    bank: String(row.bank || ""),
    details: details.filter(([, value]) => value) as Array<[string, string]>,
    dealId: String(row.dealId || ""),
    dealTitle: String(row.dealTitle || ""),
    note: String(row.note || ""),
    status,
    statusLabel: PAYMENT_STATUS_LABEL[status],
    statusClass: PAYMENT_STATUS_CLASS[status],
    reviewNote: String(row.reviewNote || ""),
    reviewedBy: String(row.reviewedBy || ""),
    reviewedAtLabel: reviewedAt && !Number.isNaN(reviewedAt.getTime()) ? reviewedAt.toLocaleString("fa-IR", { timeZone: "Asia/Tehran" }) : "",
    submittedAtLabel: row.createdAt ? new Date(String(row.createdAt)).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" }) : "",
    customerName: String(row.customerName || ""),
    customerDidarId: String(row.customerDidarId || ""),
  };
}

function ToFaDigits(value: string): string {
  return value.replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

export async function ListCustomerPayments(customerMongoId: string) {
  const rows = await CustomerPayment.find({ customerMongoId }).sort({ createdAt: -1 }).limit(100).lean();
  return rows.map((row) => PresentPayment(row as Record<string, unknown>));
}

export const REVIEW_PAGE_SIZE = 20;

export async function ListPaymentsForReview(status: PaymentStatus | "", page: number, q = "") {
  const filter: Record<string, unknown> = status ? { status } : {};
  const term = ToEnglishDigits(q).trim().slice(0, 60);
  if (term) {
    const safe = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = ["customerName", "trackingCode", "sayadId", "chequeNumber", "dealTitle"].map((key) => ({ [key]: { $regex: safe, $options: "i" } }));
  }
  const current = Math.max(1, Math.floor(page) || 1);
  const [rows, total, counts] = await Promise.all([
    CustomerPayment.find(filter).sort({ status: 1, createdAt: -1 }).skip((current - 1) * REVIEW_PAGE_SIZE).limit(REVIEW_PAGE_SIZE).lean(),
    CustomerPayment.countDocuments(filter),
    CustomerPayment.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const countBy = Object.fromEntries(counts.map((item) => [item._id, item.n])) as Record<string, number>;
  return {
    items: rows.map((row) => PresentPayment(row as Record<string, unknown>)),
    total,
    page: current,
    pageCount: Math.max(1, Math.ceil(total / REVIEW_PAGE_SIZE)),
    counts: {
      all: Object.values(countBy).reduce((sum, n) => sum + n, 0),
      pending: countBy.pending || 0,
      verified: countBy.verified || 0,
      rejected: countBy.rejected || 0,
    },
  };
}

export async function ReviewCustomerPayment(id: string, status: unknown, note: unknown, reviewer: string): Promise<void> {
  if (!mongoose.isValidObjectId(id)) {
    throw new HttpError("پرداخت یافت نشد.", 404);
  }
  const next = String(status || "") as PaymentStatus;
  if (!PAYMENT_STATUSES.includes(next)) {
    throw new HttpError("وضعیت نامعتبر است.", 400);
  }
  const reviewNote = String(note ?? "").trim().slice(0, 500);
  if (next === "rejected" && !reviewNote) {
    throw new HttpError("برای رد پرداخت، لطفاً دلیل آن را بنویسید تا برای مشتری نمایش داده شود.", 400);
  }
  const updated = await CustomerPayment.findByIdAndUpdate(id, {
    $set: { status: next, reviewNote, reviewedBy: reviewer, reviewedAt: next === "pending" ? null : new Date() },
  });
  if (!updated) {
    throw new HttpError("پرداخت یافت نشد.", 404);
  }
}
