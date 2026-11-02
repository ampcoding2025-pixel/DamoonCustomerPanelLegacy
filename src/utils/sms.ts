import { SmsLog, type SmsKind, type SmsStatus } from "../models/sms-log";
import {
  GetSmsApiKey,
  GetSmsProvider,
  GetSmsSenderLine,
  IsSmsEnabled,
  NormalizeGhasedakApiKey,
} from "./settings";
import { ToEnglishDigits } from "./password";

/** Official Ghasedak REST base (same as ghasedaksms SDK). */
const GHASEDAK_API_BASE =
  (process.env.GHASEDAK_API_BASE || "https://gw.ghasedak.me/Rest/api/v1/WebService").replace(/\/$/, "");

export const PRE_INVOICE_SMS_TEMPLATE =
  "مشتری گرامی، پیش‌فاکتور سفارش {dealId} صادر شد. برای مشاهده و تأیید آن به پنل باشگاه مشتریان دامون مراجعه فرمایید.";

export const SMS_PROVIDER = "ghasedak" as const;

export type SendSmsInput = {
  phone: string;
  message: string;
  kind?: SmsKind;
  quoteId?: string;
  dealId?: string;
  quoteNumber?: string;
  externalRef?: string;
};

export type SendSmsResult = {
  ok: boolean;
  skipped?: boolean;
  error?: string;
  logId?: string;
  messageId?: string;
};

export type SmsLogView = {
  id: string;
  kind: string;
  kindLabel: string;
  provider: string;
  phone: string;
  message: string;
  status: string;
  statusLabel: string;
  statusClass: string;
  error: string;
  quoteNumber: string;
  dealId: string;
  createdAt: string;
};

export type GhasedakAccountInfo = {
  ok: boolean;
  credit?: number;
  message?: string;
};

type GhasedakApiResponse = {
  isSuccess?: boolean;
  statusCode?: number;
  message?: string;
  data?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseGhasedakResponse(raw: unknown): GhasedakApiResponse {
  if (typeof raw === "string") {
    try {
      return parseGhasedakResponse(JSON.parse(raw) as unknown);
    } catch {
      return { isSuccess: false, message: raw };
    }
  }
  return isRecord(raw) ? (raw as GhasedakApiResponse) : { isSuccess: false, message: "پاسخ نامعتبر از قاصدک" };
}

function formatGhasedakError(status: number, message: string): string {
  return String(message || "").trim() || `Ghasedak HTTP ${status}`;
}

async function ghasedakRequest(path: string, apiKey: string, init?: RequestInit): Promise<GhasedakApiResponse> {
  const key = NormalizeGhasedakApiKey(apiKey);
  const res = await fetch(`${GHASEDAK_API_BASE}/${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "cache-control": "no-cache",
      ApiKey: key,
      ...(init?.headers || {}),
    },
  });
  const payload = parseGhasedakResponse(await res.json().catch(() => null));
  if (!res.ok || payload.isSuccess === false) {
    throw new Error(formatGhasedakError(res.status, String(payload.message || "")));
  }
  return payload;
}

export function FormatSmsPhone(raw: unknown): string {
  let digits = ToEnglishDigits(String(raw || "")).replace(/\D/g, "");
  if (!digits) {
    return "";
  }
  if (digits.startsWith("0098")) {
    digits = digits.slice(4);
  } else if (digits.startsWith("98") && digits.length >= 12) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith("9")) {
    digits = `0${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("09")) {
    return digits;
  }
  if (digits.length >= 10) {
    return digits;
  }
  return "";
}

export function SmsKindLabel(kind: string): string {
  switch (kind) {
    case "pre-invoice":
      return "پیش‌فاکتور";
    case "test":
      return "تست";
    default:
      return "سایر";
  }
}

export function SmsStatusLabel(status: string): string {
  switch (status) {
    case "sent":
      return "ارسال‌شده";
    case "skipped":
      return "رد شده";
    default:
      return "خطا";
  }
}

export function SmsStatusClass(status: string): string {
  switch (status) {
    case "sent":
      return "bg-emerald-100 text-emerald-800";
    case "skipped":
      return "bg-amber-100 text-amber-800";
    default:
      return "bg-red-100 text-red-800";
  }
}

function serializeSmsLog(row: Record<string, unknown>): SmsLogView {
  const status = String(row.status || "failed");
  return {
    id: String(row._id || ""),
    kind: String(row.kind || "other"),
    kindLabel: SmsKindLabel(String(row.kind || "other")),
    provider: String(row.provider || SMS_PROVIDER),
    phone: String(row.phone || ""),
    message: String(row.message || ""),
    status,
    statusLabel: SmsStatusLabel(status),
    statusClass: SmsStatusClass(status),
    error: String(row.error || ""),
    quoteNumber: String(row.quoteNumber || ""),
    dealId: String(row.dealId || ""),
    createdAt: row.createdAt ? new Date(row.createdAt as string | Date).toISOString() : "",
  };
}

export function RenderSmsTemplate(
  template: string,
  vars: Record<string, string | number | undefined>
): string {
  return String(template || "").replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = vars[key];
    return value == null ? "" : String(value);
  });
}

async function sendViaGhasedak(
  phone: string,
  message: string,
  apiKey: string,
  lineNumber: string,
  clientReferenceId?: string
): Promise<string | undefined> {
  const body: Record<string, string | boolean> = {
    message,
    receptor: phone,
    udh: false,
  };
  if (lineNumber) {
    body.linenumber = lineNumber;
    body.lineNumber = lineNumber;
  }
  if (clientReferenceId) {
    body.clientReferenceId = clientReferenceId;
  }

  const payload = await ghasedakRequest("SendSingleSMS", apiKey, {
    method: "POST",
    body: JSON.stringify(body),
  });

  if (isRecord(payload.data)) {
    const messageId = payload.data.messageId ?? payload.data.MessageId ?? payload.data.id;
    if (messageId != null) {
      return String(messageId);
    }
  }
  return undefined;
}

export async function GetGhasedakAccountInfo(): Promise<GhasedakAccountInfo> {
  const apiKey = await GetSmsApiKey();
  if (!apiKey) {
    return { ok: false, message: "کلید API قاصدک تنظیم نشده است." };
  }

  try {
    const payload = await ghasedakRequest("GetAccountInformation", apiKey, { method: "GET" });
    const data = isRecord(payload.data) ? payload.data : {};
    const credit = Number(data.credit ?? data.Credit ?? data.balance ?? data.Balance);
    return {
      ok: true,
      credit: Number.isFinite(credit) ? credit : undefined,
      message: String(payload.message || ""),
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "دریافت اعتبار قاصدک ناموفق بود." };
  }
}

async function writeSmsLog(
  input: SendSmsInput & { provider: string; status: SmsStatus; error?: string; externalRef?: string }
): Promise<string> {
  const row = await SmsLog.create({
    kind: input.kind || "other",
    provider: input.provider,
    phone: input.phone,
    message: input.message,
    status: input.status,
    error: String(input.error || ""),
    quoteId: String(input.quoteId || ""),
    dealId: String(input.dealId || ""),
    quoteNumber: String(input.quoteNumber || ""),
    externalRef: String(input.externalRef || ""),
  });
  return String(row._id || "");
}

export async function IsSmsConfigured(): Promise<boolean> {
  if (!(await IsSmsEnabled())) {
    return false;
  }
  const apiKey = await GetSmsApiKey();
  const sender = await GetSmsSenderLine();
  return Boolean(apiKey && sender);
}

export async function SendSms(input: SendSmsInput): Promise<SendSmsResult> {
  const phone = FormatSmsPhone(input.phone);
  const message = String(input.message || "").trim();
  const provider = await GetSmsProvider();
  const apiKey = await GetSmsApiKey();
  const sender = await GetSmsSenderLine();
  const clientReferenceId = String(input.externalRef || input.quoteId || "").trim() || undefined;

  if (!(await IsSmsEnabled())) {
    const logId = await writeSmsLog({
      ...input,
      phone: phone || String(input.phone || ""),
      message,
      provider,
      status: "skipped",
      error: "SMS غیرفعال است.",
    });
    return { ok: false, skipped: true, error: "SMS غیرفعال است.", logId };
  }

  if (!phone) {
    const logId = await writeSmsLog({
      ...input,
      phone: String(input.phone || ""),
      message,
      provider,
      status: "skipped",
      error: "شماره موبایل معتبر نیست.",
    });
    return { ok: false, skipped: true, error: "شماره موبایل معتبر نیست.", logId };
  }

  if (!message) {
    const logId = await writeSmsLog({
      ...input,
      phone,
      message,
      provider,
      status: "skipped",
      error: "متن پیامک خالی است.",
    });
    return { ok: false, skipped: true, error: "متن پیامک خالی است.", logId };
  }

  if (!apiKey || !sender) {
    const logId = await writeSmsLog({
      ...input,
      phone,
      message,
      provider,
      status: "failed",
      error: "تنظیمات قاصدک ناقص است (ApiKey یا lineNumber).",
    });
    return { ok: false, error: "تنظیمات قاصدک ناقص است (ApiKey یا lineNumber).", logId };
  }

  try {
    const messageId = await sendViaGhasedak(phone, message, apiKey, sender, clientReferenceId);
    const logId = await writeSmsLog({
      ...input,
      phone,
      message,
      provider,
      status: "sent",
      externalRef: messageId || clientReferenceId || "",
    });
    return { ok: true, logId, messageId };
  } catch (err) {
    const error = err instanceof Error ? err.message : "ارسال SMS ناموفق بود.";
    const logId = await writeSmsLog({ ...input, phone, message, provider, status: "failed", error });
    return { ok: false, error, logId };
  }
}

export async function HasPreInvoiceSmsForQuote(quoteId: string): Promise<boolean> {
  const id = String(quoteId || "").trim();
  if (!id) {
    return false;
  }
  const row = await SmsLog.findOne({ kind: "pre-invoice", quoteId: id, status: "sent" }).select("_id").lean();
  return Boolean(row);
}

export async function ListSmsLogsPaged(page = 1, limit = 20): Promise<{
  logs: SmsLogView[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}> {
  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safeLimit = Math.min(50, Math.max(5, Math.floor(Number(limit) || 20)));
  const skip = (safePage - 1) * safeLimit;
  const [total, rows] = await Promise.all([
    SmsLog.countDocuments(),
    SmsLog.find().sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
  ]);
  return {
    logs: rows.map((row) => serializeSmsLog(row as Record<string, unknown>)),
    total,
    page: safePage,
    limit: safeLimit,
    pageCount: Math.max(1, Math.ceil(total / safeLimit) || 1),
  };
}

export async function BuildPreInvoiceSmsMessage(input: { dealId?: string }): Promise<string> {
  return RenderSmsTemplate(PRE_INVOICE_SMS_TEMPLATE, {
    dealId: input.dealId || "—",
  });
}

export async function SkipSms(
  input: SendSmsInput & { reason: string }
): Promise<SendSmsResult> {
  const provider = await GetSmsProvider();
  const phone = FormatSmsPhone(input.phone) || String(input.phone || "");
  const message = String(input.message || "").trim();
  const logId = await writeSmsLog({
    ...input,
    phone,
    message,
    provider,
    status: "skipped",
    error: input.reason,
  });
  return { ok: false, skipped: true, error: input.reason, logId };
}

export function ParseJsonRecord(raw: unknown): Record<string, unknown> | null {
  if (isRecord(raw)) {
    return raw;
  }
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
