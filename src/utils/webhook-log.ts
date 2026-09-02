import type { Request } from "express";
import { WebhookLog, WEBHOOK_SOURCES, WEBHOOK_STATUSES, type WebhookSource, type WebhookStatus } from "../models/webhook-log";
import { IsDebugModeEnabledSync } from "./debug";
import { ToEnglishDigits } from "./password";

const MAX_PAYLOAD_BYTES = 32_768;
const MAX_HEADER_VALUE = 512;

export type WebhookLogInput = {
  source: WebhookSource;
  route: string;
  method?: string;
  status: WebhookStatus;
  httpStatus?: number;
  authOk?: boolean;
  externalId?: string;
  ip?: string;
  userAgent?: string;
  query?: string;
  headers?: Record<string, string>;
  payload?: unknown;
  error?: string;
  durationMs?: number;
};

export type WebhookLogQuery = Record<string, unknown>;

export type WebhookLogView = {
  id: string;
  source: string;
  sourceLabel: string;
  route: string;
  method: string;
  status: string;
  statusLabel: string;
  statusClass: string;
  httpStatus: number;
  authOk: boolean;
  externalId: string;
  ip: string;
  userAgent: string;
  query: string;
  headers: Record<string, string>;
  payload: unknown;
  payloadTruncated: boolean;
  error: string;
  durationMs: number;
  createdAt: string;
};

export type WebhookLogsPage = {
  logs: WebhookLogView[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clampLimit(value: unknown, fallback = 20): number {
  const parsed = Math.floor(Number(value) || fallback);
  return Math.min(100, Math.max(5, parsed || fallback));
}

function clampPage(value: unknown): number {
  return Math.max(1, Math.floor(Number(value) || 1));
}

function pickString(value: unknown, max = 240): string {
  const text = String(value ?? "").trim();
  if (!text) {
    return "";
  }
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function sanitizeHeaders(headers: Record<string, unknown> | undefined): Record<string, string> {
  if (!headers) {
    return {};
  }
  const allowed = ["content-type", "content-length", "x-forwarded-for", "x-real-ip", "accept", "host"];
  const out: Record<string, string> = {};
  for (const key of allowed) {
    const value = headers[key] ?? headers[key.toUpperCase()];
    if (value != null && value !== "") {
      out[key] = pickString(Array.isArray(value) ? value.join(", ") : value, MAX_HEADER_VALUE);
    }
  }
  return out;
}

function sanitizePayload(payload: unknown): { value: unknown; truncated: boolean } {
  if (payload == null) {
    return { value: null, truncated: false };
  }

  let serialized = "";
  try {
    serialized = JSON.stringify(payload);
  } catch {
    return { value: { _error: "payload_not_serializable" }, truncated: false };
  }

  if (Buffer.byteLength(serialized, "utf8") <= MAX_PAYLOAD_BYTES) {
    try {
      return { value: JSON.parse(serialized), truncated: false };
    } catch {
      return { value: pickString(serialized, MAX_PAYLOAD_BYTES), truncated: true };
    }
  }

  return {
    value: {
      _truncated: true,
      preview: serialized.slice(0, MAX_PAYLOAD_BYTES),
    },
    truncated: true,
  };
}

export function MaskWebhookRoute(path: string): string {
  return String(path || "")
    .replace(/\/webhooks\/bale\/[^/?#]+/i, "/webhooks/bale/:secret")
    .replace(/\/webhooks\/[^/?#]+\/[^/?#]+/i, (match) => {
      const parts = match.split("/");
      if (parts.length >= 4) {
        parts[parts.length - 1] = ":secret";
      }
      return parts.join("/");
    });
}

export function ExtractWebhookExternalId(source: WebhookSource, payload: unknown): string {
  if (source === "bale" && isRecord(payload)) {
    const updateId = payload.update_id;
    if (updateId != null && updateId !== "") {
      return String(updateId);
    }
    const message = isRecord(payload.message) ? payload.message : null;
    if (message?.message_id != null) {
      return String(message.message_id);
    }
  }

  if (source === "didar" && isRecord(payload)) {
    const data = isRecord(payload.data) ? payload.data : payload;
    const meta = isRecord(payload.meta) ? payload.meta : null;
    for (const value of [data.Id, meta?.entityId, data.DealId, data.dealId, payload.EventId, payload.eventId]) {
      if (value != null && String(value).trim()) {
        return String(value).trim();
      }
    }
    for (const key of ["EventId", "eventId", "Id", "id", "RequestId", "requestId", "DealId", "dealId"]) {
      const value = payload[key];
      if (value != null && String(value).trim()) {
        return String(value).trim();
      }
    }
  }

  return "";
}

export function WebhookSourceLabel(source: string): string {
  if (source === "bale") {
    return "بله";
  }
  if (source === "didar") {
    return "دیدار";
  }
  return "سایر";
}

export function WebhookStatusLabel(status: string): string {
  switch (status) {
    case "processed":
      return "پردازش‌شده";
    case "rejected":
      return "رد شده";
    case "failed":
      return "خطا";
    default:
      return "دریافت‌شده";
  }
}

export function WebhookStatusClass(status: string): string {
  switch (status) {
    case "processed":
      return "bg-emerald-100 text-emerald-800";
    case "rejected":
      return "bg-amber-100 text-amber-800";
    case "failed":
      return "bg-red-100 text-red-800";
    default:
      return "bg-sky-100 text-sky-800";
  }
}

function serializeWebhookLog(row: Record<string, unknown>): WebhookLogView {
  const status = String(row.status || "received");
  const headers = isRecord(row.headers) ? (row.headers as Record<string, string>) : {};
  return {
    id: String(row._id || ""),
    source: String(row.source || "other"),
    sourceLabel: WebhookSourceLabel(String(row.source || "other")),
    route: String(row.route || ""),
    method: String(row.method || "POST"),
    status,
    statusLabel: WebhookStatusLabel(status),
    statusClass: WebhookStatusClass(status),
    httpStatus: Number(row.httpStatus) || 0,
    authOk: Boolean(row.authOk),
    externalId: String(row.externalId || ""),
    ip: String(row.ip || ""),
    userAgent: String(row.userAgent || ""),
    query: String(row.query || ""),
    headers,
    payload: row.payload ?? null,
    payloadTruncated: Boolean(row.payloadTruncated),
    error: String(row.error || ""),
    durationMs: Number(row.durationMs) || 0,
    createdAt: row.createdAt ? new Date(row.createdAt as string | Date).toISOString() : "",
  };
}

export function ParseWebhookLogQuery(input: WebhookLogQuery = {}): {
  source: string;
  status: string;
  q: string;
  page: number;
  limit: number;
} {
  const source = String(input.source || "").trim();
  const status = String(input.status || "").trim();
  const q = ToEnglishDigits(String(input.q || "")).trim();
  return {
    source: WEBHOOK_SOURCES.includes(source as WebhookSource) ? source : "",
    status: WEBHOOK_STATUSES.includes(status as WebhookStatus) ? status : "",
    q,
    page: clampPage(input.page),
    limit: clampLimit(input.limit),
  };
}

function buildWebhookLogFilter(parsed: ReturnType<typeof ParseWebhookLogQuery>): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  if (parsed.source) {
    filter.source = parsed.source;
  }
  if (parsed.status) {
    filter.status = parsed.status;
  }
  if (parsed.q) {
    const regex = new RegExp(parsed.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ externalId: regex }, { ip: regex }, { route: regex }, { error: regex }, { userAgent: regex }];
  }
  return filter;
}

export async function RecordWebhookLog(input: WebhookLogInput): Promise<void> {
  if (!IsDebugModeEnabledSync()) {
    return;
  }

  const payloadResult = sanitizePayload(input.payload);
  await WebhookLog.create({
    source: input.source,
    route: MaskWebhookRoute(input.route),
    method: pickString(input.method || "POST", 16) || "POST",
    status: input.status,
    httpStatus: Number(input.httpStatus) || 0,
    authOk: Boolean(input.authOk),
    externalId: pickString(input.externalId || "", 120),
    ip: pickString(input.ip || "", 120),
    userAgent: pickString(input.userAgent || "", 512),
    query: pickString(input.query || "", 512),
    headers: input.headers || {},
    payload: payloadResult.value,
    payloadTruncated: payloadResult.truncated,
    error: pickString(input.error || "", 1000),
    durationMs: Math.max(0, Math.floor(Number(input.durationMs) || 0)),
  });
}

export function WebhookLogContextFromRequest(req: Request): {
  route: string;
  method: string;
  ip: string;
  userAgent: string;
  query: string;
  headers: Record<string, string>;
  payload: unknown;
} {
  const queryIndex = req.originalUrl.indexOf("?");
  return {
    route: req.originalUrl.split("?")[0] || req.path,
    method: String(req.method || "POST").toUpperCase(),
    ip: pickString(req.ip || req.socket.remoteAddress || "", 120),
    userAgent: pickString(req.get("user-agent") || "", 512),
    query: queryIndex >= 0 ? req.originalUrl.slice(queryIndex + 1) : "",
    headers: sanitizeHeaders(req.headers as Record<string, unknown>),
    payload: req.body,
  };
}

export async function ListWebhookLogsPaged(query: WebhookLogQuery = {}): Promise<WebhookLogsPage> {
  const parsed = ParseWebhookLogQuery(query);
  const filter = buildWebhookLogFilter(parsed);
  const skip = (parsed.page - 1) * parsed.limit;

  const [total, rows] = await Promise.all([
    WebhookLog.countDocuments(filter),
    WebhookLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(parsed.limit).lean(),
  ]);

  return {
    logs: rows.map((row) => serializeWebhookLog(row as Record<string, unknown>)),
    total,
    page: parsed.page,
    limit: parsed.limit,
    pageCount: Math.max(1, Math.ceil(total / parsed.limit) || 1),
  };
}

export async function GetWebhookLogById(id: string): Promise<WebhookLogView | null> {
  const row = await WebhookLog.findById(id).lean();
  if (!row) {
    return null;
  }
  return serializeWebhookLog(row as Record<string, unknown>);
}

export function FormatWebhookLogForCopy(log: WebhookLogView): string {
  return JSON.stringify(
    {
      id: log.id,
      source: log.source,
      sourceLabel: log.sourceLabel,
      createdAt: log.createdAt,
      method: log.method,
      route: log.route,
      query: log.query,
      httpStatus: log.httpStatus,
      status: log.status,
      statusLabel: log.statusLabel,
      authOk: log.authOk,
      externalId: log.externalId,
      ip: log.ip,
      userAgent: log.userAgent,
      headers: log.headers,
      payload: log.payload,
      payloadTruncated: log.payloadTruncated,
      error: log.error,
      durationMs: log.durationMs,
    },
    null,
    2
  );
}
