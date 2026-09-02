import { DidarCustomer } from "../models/didar-customer";
import { PurchaseRequest } from "../models/purchase-request";
import { IsUsableDidarId } from "./didar";
import { ResolvedCustomerAccount } from "./customer-access";
import { IsDidarTrue } from "./didar-view";
import {
  BuildPreInvoiceSmsMessage,
  FormatSmsPhone,
  HasPreInvoiceSmsForQuote,
  ParseJsonRecord,
  SendSms,
  SkipSms,
  type SendSmsResult,
} from "./sms";

export type DidarPreInvoicePayload = {
  quoteId: string;
  dealId: string;
  quoteNumber: string;
  buyerName: string;
  phone: string;
  amount: number;
  invoiceType: string;
  actionType: string;
};

type DealPortalSmsRecipient =
  | { ok: true; phone: string; customerName: string }
  | { ok: false; reason: string; phone?: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function textOf(record: Record<string, unknown> | null | undefined, ...keys: string[]): string {
  if (!record) {
    return "";
  }
  for (const key of keys) {
    const value = record[key];
    if (value != null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
}

function buyerPhoneFromInfo(buyerInfo: Record<string, unknown> | null): string {
  if (!buyerInfo) {
    return "";
  }
  const mobile = FormatSmsPhone(buyerInfo.BuyerMobilePhone);
  if (mobile) {
    return mobile;
  }
  return FormatSmsPhone(buyerInfo.BuyerPhone);
}

async function resolveDealPortalSmsRecipient(dealId: string): Promise<DealPortalSmsRecipient> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return { ok: false, reason: "شناسه معامله نامعتبر است." };
  }

  const request = await PurchaseRequest.findOne({ didarDealId: new RegExp(`^${id}$`, "i") })
    .select("customerMongoId customerDidarId")
    .lean();

  if (!request) {
    return { ok: false, reason: "این معامله از پورتال ثبت نشده است." };
  }

  const customerMongoId = String(request.customerMongoId || "").trim();
  const customerDidarId = String(request.customerDidarId || "").trim();
  const customer = customerMongoId
    ? await DidarCustomer.findById(customerMongoId).lean()
    : customerDidarId
      ? await DidarCustomer.findOne({ Id: customerDidarId }).lean()
      : null;

  if (!customer) {
    return { ok: false, reason: "مشتری ثبت‌کننده معامله یافت نشد." };
  }

  const record = customer as Record<string, unknown>;
  if (!IsDidarTrue(record.CanAccessToPanel)) {
    const account = ResolvedCustomerAccount(record);
    const phone = FormatSmsPhone(account.mobile) || FormatSmsPhone(record.MobilePhone);
    return {
      ok: false,
      reason: "دسترسی مشتری به پورتال فعال نیست.",
      phone,
    };
  }

  const account = ResolvedCustomerAccount(record);
  const phone = FormatSmsPhone(account.mobile) || FormatSmsPhone(record.MobilePhone);
  if (!phone) {
    return { ok: false, reason: "شماره موبایل مشتری ثبت نشده است." };
  }

  return { ok: true, phone, customerName: account.displayName || "مشتری" };
}

export function ParseDidarPreInvoiceWebhook(body: unknown): DidarPreInvoicePayload | null {
  if (!isRecord(body)) {
    return null;
  }

  const data = isRecord(body.data) ? body.data : body;
  const meta = isRecord(body.meta) ? body.meta : null;
  const buyerInfo = ParseJsonRecord(data.BuyerInfo);

  const quoteId = String(data.Id ?? meta?.entityId ?? "").trim();
  const dealId = String(data.DealId ?? "").trim();
  const quoteNumber = String(data.QuoteFormattedNumber ?? data.InvoiceFormattedNumber ?? "").trim();
  const buyerName =
    textOf(buyerInfo, "BuyerName") ||
    textOf(buyerInfo, "BuyerTitle") ||
    String(data.BuyerName || "").trim() ||
    "مشتری";
  const phone = buyerPhoneFromInfo(buyerInfo);
  const amount = Number(data.TotalFinalPrice ?? data.FinalPrice ?? data.TotalPrice) || 0;
  const invoiceType = String(data.InvoiceType ?? meta?.entityTitle ?? "").trim();
  const actionType = String(meta?.actionTypeTitle ?? meta?.actionType ?? "").trim();

  if (!quoteId && !dealId) {
    return null;
  }

  return {
    quoteId,
    dealId,
    quoteNumber,
    buyerName,
    phone,
    amount,
    invoiceType,
    actionType,
  };
}

export async function ProcessDidarPreInvoiceWebhook(body: unknown): Promise<SendSmsResult & { payload?: DidarPreInvoicePayload }> {
  const payload = ParseDidarPreInvoiceWebhook(body);
  if (!payload) {
    return { ok: false, error: "ساختار webhook پیش‌فاکتور نامعتبر است." };
  }

  if (payload.invoiceType && !/quote|proforma|preinvoice/i.test(payload.invoiceType)) {
    return { ok: false, skipped: true, error: "نوع سند پیش‌فاکتور نیست." };
  }

  if (payload.actionType && !/add|create|insert/i.test(payload.actionType)) {
    return { ok: false, skipped: true, error: "نوع رویداد Add نیست." };
  }

  if (payload.quoteId && (await HasPreInvoiceSmsForQuote(payload.quoteId))) {
    return { ok: true, skipped: true, error: "برای این پیش‌فاکتور قبلاً SMS ارسال شده است." };
  }

  if (!payload.dealId) {
    return { ok: false, skipped: true, error: "شناسه معامله در webhook موجود نیست." };
  }

  const recipient = await resolveDealPortalSmsRecipient(payload.dealId);
  if (!recipient.ok) {
    const message = await BuildPreInvoiceSmsMessage({ dealId: payload.dealId });
    const result = await SkipSms({
      phone: recipient.phone || "",
      message,
      kind: "pre-invoice",
      quoteId: payload.quoteId,
      dealId: payload.dealId,
      quoteNumber: payload.quoteNumber,
      externalRef: payload.quoteId,
      reason: recipient.reason,
    });
    return { ...result, payload };
  }

  const message = await BuildPreInvoiceSmsMessage({ dealId: payload.dealId });
  const result = await SendSms({
    phone: recipient.phone,
    message,
    kind: "pre-invoice",
    quoteId: payload.quoteId,
    dealId: payload.dealId,
    quoteNumber: payload.quoteNumber,
    externalRef: payload.quoteId,
  });

  return { ...result, payload };
}
