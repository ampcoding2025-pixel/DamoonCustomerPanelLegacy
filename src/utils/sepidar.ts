import type { SepidarSyncProgress } from "@/types/didar";
import { DidarProduct } from "../models/didar-product";
import type { DidarRecord } from "../models/didar-user";
import { HttpError } from "./http-error";
import {
  GetSepidarApiKey,
  GetSepidarApiPassword,
  GetSepidarApiUrl,
  RecordDidarProductSync,
} from "./settings";

const PAGE_SIZE = 100;
const SYNC_ERROR_BREAK_MS = 60_000;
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

export type { SepidarSyncProgress } from "@/types/didar";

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

export function GetSepidarProductSyncProgress(): SepidarSyncProgress {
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

export function SepidarItemToProduct(row: unknown): DidarRecord | null {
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
    GetSepidarApiKey(),
    GetSepidarApiPassword(),
    GetSepidarApiUrl(),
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
    const doc = SepidarItemToProduct(row);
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

export async function RunSepidarProductPage(offset = 1, alreadyUpserted = 0): Promise<{
  upserted: number;
  total: number;
  nextOffset: number;
  received: number;
  done: boolean;
  message: string;
}> {
  if (job.busy) {
    throw new HttpError("همگام‌سازی محصولات در حال انجام است. کمی بعد دوباره تلاش کنید.", 429);
  }

  job.busy = true;
  const page = Math.max(1, Math.floor(offset) || 1);
  const prior = Math.max(0, Math.floor(alreadyUpserted) || 0);

  try {
    if (page > MAX_PAGES) {
      await RecordDidarProductSync(prior);
      const message = `${prior.toLocaleString("fa-IR")} محصول از سپیدار با موفقیت همگام‌سازی شد.`;
      setProgress({ running: false, done: true, upserted: prior, total: prior, error: "", message });
      return { upserted: prior, total: prior, nextOffset: page, received: 0, done: true, message };
    }

    setProgress({
      running: true,
      done: false,
      error: "",
      upserted: prior,
      total: prior,
      message: page === 1 ? "در حال اتصال به سپیدار…" : `در حال دریافت صفحه ${page.toLocaleString("fa-IR")}…`,
    });

    const { token, password, apiUrl } = await requireSepidarCredentials();
    const items = await fetchItemList({ apiUrl, token, password, limit: PAGE_SIZE, offset: page });
    const { count, failed } = await upsertSepidarProducts(items, new Date());
    const upserted = prior + count;
    const done = !items.length || items.length < PAGE_SIZE;
    let message = `صفحه ${page.toLocaleString("fa-IR")}: ${items.length.toLocaleString("fa-IR")} دریافت شد — ${upserted.toLocaleString("fa-IR")} محصول ذخیره شد.`;
    if (failed) {
      message += ` ${failed.toLocaleString("fa-IR")} مورد بدون کد کالا رد شد.`;
    }
    if (done) {
      await RecordDidarProductSync(upserted);
      message = `${upserted.toLocaleString("fa-IR")} محصول از سپیدار با موفقیت همگام‌سازی شد.`;
    }

    setProgress({ running: !done, done, upserted, total: upserted, error: "", message });
    return { upserted, total: upserted, nextOffset: page + 1, received: items.length, done, message };
  } finally {
    job.busy = false;
  }
}

export function StartSepidarProductSync(): SepidarSyncProgress {
  if (!job.progress.running) {
    setProgress({
      running: true,
      upserted: 0,
      total: 0,
      message: "شروع همگام‌سازی…",
      error: "",
      done: false,
    });
    void RunSepidarProductSync().catch(() => undefined);
  }

  return GetSepidarProductSyncProgress();
}

export async function RunSepidarProductSync(): Promise<{ count: number }> {
  if (job.busy) {
    throw new HttpError("همگام‌سازی محصولات در حال انجام است. کمی بعد دوباره تلاش کنید.", 429);
  }

  job.busy = true;
  setProgress({
    running: true,
    upserted: 0,
    total: 0,
    message: "در حال اتصال به سپیدار…",
    error: "",
    done: false,
  });

  try {
    const { token, password, apiUrl } = await requireSepidarCredentials();
    const syncedAt = new Date();
    let offset = 1;
    let upserted = 0;

    while (offset <= MAX_PAGES) {
      try {
        setProgress({
          message: offset === 1 ? "در حال دریافت اولین دسته از سپیدار…" : `در حال دریافت صفحه ${offset.toLocaleString("fa-IR")}…`,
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
      } catch (err) {
        const fail = err instanceof Error ? sanitizeSepidarText(err.message) : "همگام‌سازی محصولات با سپیدار انجام نشد.";
        setProgress({
          running: true,
          done: false,
          error: "",
          message: `${fail} یک دقیقه وقفه، ادامه از صفحه ${offset.toLocaleString("fa-IR")}…`,
        });
        await sleep(SYNC_ERROR_BREAK_MS);
      }
    }

    await RecordDidarProductSync(upserted);
    setProgress({
      running: false,
      done: true,
      upserted,
      total: upserted,
      message: `${upserted.toLocaleString("fa-IR")} محصول از سپیدار با موفقیت همگام‌سازی شد.`,
    });
    return { count: upserted };
  } catch (err) {
    const message = err instanceof Error ? sanitizeSepidarText(err.message) : "همگام‌سازی محصولات با سپیدار انجام نشد.";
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
