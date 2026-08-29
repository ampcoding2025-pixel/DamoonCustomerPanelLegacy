import { DidarProduct } from "../models/didar-product";
import type { DidarRecord } from "../models/didar-user";
import { HttpError } from "./http-error";
import {
  getSepidarApiKey,
  getSepidarApiPassword,
  getSepidarApiUrl,
  recordDidarProductSync,
} from "./settings";

const PAGE_SIZE = 500;
const PAGE_DELAY_MS = 15_000;
const FETCH_TIMEOUT_MS = 60_000;
const MAX_PAGES = 2000;

const ARABIC_TO_PERSIAN: Record<string, string> = {
  ي: "ی",
  ى: "ی",
  ئ: "ی",
  ك: "ک",
  ة: "ه",
  ۀ: "ه",
  ؤ: "و",
  إ: "ا",
  أ: "ا",
  ٱ: "ا",
  "٠": "۰",
  "١": "۱",
  "٢": "۲",
  "٣": "۳",
  "٤": "۴",
  "٥": "۵",
  "٦": "۶",
  "٧": "۷",
  "٨": "۸",
  "٩": "۹",
};

export type SepidarSyncProgress = {
  running: boolean;
  upserted: number;
  total: number;
  message: string;
  error: string;
  done: boolean;
};

function blankProgress(): SepidarSyncProgress {
  return {
    running: false,
    upserted: 0,
    total: 0,
    message: "",
    error: "",
    done: false,
  };
}

const job = {
  busy: false,
  progress: blankProgress(),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitizeSepidarText(value: unknown): string {
  return String(value || "")
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer ***")
    .replace(/(api[_-]?key|token|password|apikey)=[^&\s'"]+/gi, "$1=***");
}

function fromArabic(text: string): string {
  if (!text || !/[\u0600-\u06FF]/.test(text)) {
    return text;
  }

  return text.replace(/[\u0600-\u06FF]/g, (char) => ARABIC_TO_PERSIAN[char] || char);
}

function normalizePayload(value: unknown): unknown {
  if (typeof value === "string") {
    return fromArabic(value);
  }

  if (Array.isArray(value)) {
    return value.map(normalizePayload);
  }

  if (!isRecord(value)) {
    return value;
  }

  const next: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    next[fromArabic(key)] = normalizePayload(item);
  }
  return next;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function setProgress(patch: Partial<SepidarSyncProgress>): SepidarSyncProgress {
  job.progress = { ...job.progress, ...patch };
  return { ...job.progress };
}

export function getSepidarProductSyncProgress(): SepidarSyncProgress {
  return { ...job.progress };
}

function numberValue(record: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = Number(record[key]);
    if (Number.isFinite(value)) {
      return value;
    }
  }
  return 0;
}

function textValue(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (value != null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
}

export function sepidarItemToProduct(row: unknown): DidarRecord | null {
  if (!isRecord(row)) {
    return null;
  }

  const ItemCode = textValue(row, "ItemCode", "itemcode", "Code");
  if (!ItemCode) {
    return null;
  }

  const ItemTitle = textValue(row, "ItemTitle", "itemtitle", "Title") || ItemCode;
  const RowID = Number(row.RowID ?? row.rowid ?? 0) || 0;
  const Quantity = numberValue(row, "Quantity", "quantity");
  const Fee1 = numberValue(row, "Fee1", "fee1");
  const Fee2 = numberValue(row, "Fee2", "fee2");
  const now = new Date();

  return {
    ...row,
    Id: ItemCode,
    Title: ItemTitle,
    Code: ItemCode,
    Quantity,
    UnitPrice: Fee1,
    FinalPrice: Fee1,
    Fee1,
    Fee2,
    RowID,
    ItemCode,
    ItemTitle,
    source: "sepidar",
    syncedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function unpackItemList(payload: unknown): unknown[] {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (isRecord(payload) && Array.isArray(payload.result)) {
    return payload.result;
  }

  return [];
}

function joinApiUrl(base: string, path: string): string {
  const root = base.replace(/\/+$/, "");
  const suffix = path.replace(/^\/+/, "");
  return `${root}/${suffix}`;
}

function sepidarErrorMessage(payload: unknown, status: number): string {
  if (status === 401 || status === 403) {
    return "دسترسی به سپیدار رد شد. توکن و رمز عبور را در تنظیمات بررسی کنید.";
  }

  if (isRecord(payload)) {
    for (const key of ["result", "message", "Message", "error", "Error"]) {
      const value = payload[key];
      if (typeof value === "string" && value.trim() && value !== "true" && value !== "false") {
        return sanitizeSepidarText(value.trim());
      }
    }
  }

  return `پاسخ نامعتبر از سپیدار (${status}).`;
}

async function fetchItemList(options: {
  apiUrl: string;
  token: string;
  password: string;
  limit: number;
  offset: number;
}): Promise<unknown[]> {
  const url = new URL(joinApiUrl(options.apiUrl, "Woo/GetItemList"));
  url.searchParams.set("offset", String(options.offset));
  url.searchParams.set("limit", String(options.limit));

  const headers: Record<string, string> = {
    Accept: "application/json",
    Token: options.token,
  };

  if (options.password) {
    headers.password = options.password;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError("اتصال به سرویس محصولات سپیدار برقرار نشد.", 502);
  }

  const text = await res.text();
  let payload: unknown = null;

  if (text) {
    try {
      payload = normalizePayload(JSON.parse(text));
    } catch {
      throw new HttpError(sepidarErrorMessage(null, res.status), 502);
    }
  }

  if (!res.ok || (isRecord(payload) && payload.error)) {
    throw new HttpError(
      sepidarErrorMessage(payload, res.status),
      res.status === 401 || res.status === 403 ? res.status : 502
    );
  }

  if (!Array.isArray(payload) && !isRecord(payload)) {
    throw new HttpError("سرویس محصولات سپیدار داده نامعتبر برگرداند.", 502);
  }

  return unpackItemList(payload);
}

async function requireSepidarCredentials(): Promise<{ token: string; password: string; apiUrl: string }> {
  const [token, password, apiUrl] = await Promise.all([
    getSepidarApiKey(),
    getSepidarApiPassword(),
    getSepidarApiUrl(),
  ]);

  if (!token) {
    throw new HttpError("ابتدا توکن سپیدار را در تنظیمات ذخیره کنید.", 400);
  }

  if (!password) {
    throw new HttpError("ابتدا رمز عبور API سپیدار را در تنظیمات ذخیره کنید.", 400);
  }

  return { token, password, apiUrl };
}

async function upsertSepidarProducts(rows: unknown[], syncedAt: Date): Promise<{ count: number; failed: number }> {
  const docs: DidarRecord[] = [];
  const seen = new Set<string>();
  let failed = 0;

  for (const row of rows) {
    const doc = sepidarItemToProduct(row);
    if (!doc || seen.has(doc.Id)) {
      if (!doc) {
        failed += 1;
      }
      continue;
    }
    seen.add(doc.Id);
    docs.push(doc);
  }

  if (!docs.length) {
    return { count: 0, failed };
  }

  await DidarProduct.bulkWrite(
    docs.map((doc) => {
      const { createdAt: _createdAt, ...rest } = doc as DidarRecord & { createdAt?: Date };
      return {
        updateOne: {
          filter: { Id: doc.Id },
          update: {
            $set: { ...rest, syncedAt, updatedAt: syncedAt, source: "sepidar" },
            $setOnInsert: { createdAt: syncedAt },
          },
          upsert: true,
        },
      };
    }),
    { ordered: false }
  );

  return { count: docs.length, failed };
}

export function startSepidarProductSync(): SepidarSyncProgress {
  if (!job.progress.running) {
    setProgress({
      running: true,
      upserted: 0,
      total: 0,
      message: "شروع سینک...",
      error: "",
      done: false,
    });
    void runSepidarProductSync().catch(() => undefined);
  }

  return getSepidarProductSyncProgress();
}

export async function runSepidarProductSync(): Promise<{ count: number }> {
  if (job.busy) {
    throw new HttpError("سینک محصولات در حال انجام است. کمی بعد دوباره تلاش کنید.", 429);
  }

  job.busy = true;
  setProgress({
    running: true,
    upserted: 0,
    total: 0,
    message: "در حال اتصال به سپیدار...",
    error: "",
    done: false,
  });

  const delaySeconds = Math.round(PAGE_DELAY_MS / 1000).toLocaleString("fa-IR");

  try {
    const { token, password, apiUrl } = await requireSepidarCredentials();
    const syncedAt = new Date();
    let offset = 1;
    let upserted = 0;

    while (offset <= MAX_PAGES) {
      if (offset > 1) {
        setProgress({
          message: `توقف ${delaySeconds} ثانیه‌ای — ${upserted.toLocaleString("fa-IR")} محصول ذخیره شد.`,
        });
        await sleep(PAGE_DELAY_MS);
      }

      setProgress({
        message: offset === 1 ? "در حال دریافت اولین دسته از سپیدار..." : `در حال دریافت صفحه ${offset.toLocaleString("fa-IR")}...`,
      });

      const items = await fetchItemList({
        apiUrl,
        token,
        password,
        limit: PAGE_SIZE,
        offset,
      });

      const { count, failed } = await upsertSepidarProducts(items, syncedAt);
      upserted += count;

      let message = `صفحه ${offset.toLocaleString("fa-IR")}: ${items.length.toLocaleString("fa-IR")} دریافت شد — ${upserted.toLocaleString("fa-IR")} محصول ذخیره شد.`;
      if (failed) {
        message += ` ${failed.toLocaleString("fa-IR")} مورد بدون کد کالا رد شد.`;
      }

      setProgress({
        upserted,
        total: upserted,
        message,
      });

      if (!items.length || items.length < PAGE_SIZE) {
        break;
      }

      offset += 1;
    }

    await recordDidarProductSync(upserted);
    setProgress({
      running: false,
      done: true,
      upserted,
      total: upserted,
      message: `${upserted.toLocaleString("fa-IR")} محصول از سپیدار با موفقیت سینک شد.`,
    });
    return { count: upserted };
  } catch (err) {
    const message = err instanceof Error ? sanitizeSepidarText(err.message) : "سینک محصولات با سپیدار انجام نشد.";
    setProgress({
      running: false,
      done: true,
      error: message,
      message,
    });
    throw err;
  } finally {
    job.busy = false;
    if (job.progress.running) {
      setProgress({ running: false, done: true });
    }
  }
}
