import type { Model } from "mongoose";
import { DidarUser } from "../models/didar-user";
import { DidarCompany } from "../models/didar-company";
import { DidarCustomer } from "../models/didar-customer";
import { DidarProduct } from "../models/didar-product";
import type { DidarRecord } from "../models/didar-user";
import { getDidarApiKey, recordDidarSync, recordDidarCompanySync, recordDidarCustomerSync, recordDidarProductSync } from "./settings";
import { HttpError } from "./http-error";
import { CUSTOMER_LOCAL_KEYS, ensureCustomerCredentialsForIds } from "./customer-access";

const DIDAR_API_BASE = "https://app.didar.me/api";
const PAGE_SIZE = 100;
const COMPANY_PAGE_SIZE = 100;
const PRODUCT_PAGE_SIZE = 100;
const CUSTOMER_PAGE_SIZE = 50;
const CUSTOMER_PAGE_DELAY_MS = 5000;
const FETCH_TIMEOUT_MS = 25000;

const CONTACT_SEARCH_CRITERIA = {
  IsDeleted: 0,
  IsPinned: -1,
  IsVIP: -1,
  SortOrder: 1,
  Keywords: "",
  MobilePhone: "",
  WorkPhone: "",
  Email: "",
  NationalCode: "",
  ZipCode: "",
  CustomerCode: "",
  SearchFromTime: "1000-01-01T08:59:22Z",
  SearchToTime: "9999-12-29T08:59:22Z",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitizeDidarText(value: unknown): string {
  return String(value || "").replace(/apikey=[^&\s'"]+/gi, "apikey=***");
}

function cloneRow(row: unknown): Record<string, unknown> {
  if (!isRecord(row)) {
    return {};
  }

  return JSON.parse(JSON.stringify(row)) as Record<string, unknown>;
}

function didarRowId(row: Record<string, unknown>): string {
  const value = row.Id ?? row.id ?? row.DealId ?? row.ProductId ?? row.UserId ?? row.CompanyId ?? row.ContactId;
  if (value == null || value === "") {
    return "";
  }

  return String(value).trim();
}

function toDidarDocument(row: unknown): DidarRecord {
  const data = cloneRow(row);
  const Id = didarRowId(data);
  const now = new Date();

  return {
    ...data,
    Id,
    syncedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function uniqueById(docs: DidarRecord[]): DidarRecord[] {
  const seen = new Set<string>();
  const unique: DidarRecord[] = [];

  for (const doc of docs) {
    if (!doc.Id || seen.has(doc.Id)) {
      continue;
    }

    seen.add(doc.Id);
    unique.push(doc);
  }

  return unique;
}

function didarErrorMessage(payload: unknown, status: number): string {
  if (isRecord(payload)) {
    for (const key of ["Message", "message", "Error", "error", "Description"]) {
      const value = payload[key];
      if (typeof value === "string" && value.trim()) {
        const text = sanitizeDidarText(value.trim());
        if (/No HTTP resource was found/i.test(text)) {
          return "این متد در API دیدار وجود ندارد.";
        }
        return text;
      }
    }

    const response = payload.Response;
    if (isRecord(response)) {
      for (const key of ["Message", "Error"]) {
        const value = response[key];
        if (typeof value === "string" && value.trim()) {
          return sanitizeDidarText(value.trim());
        }
      }
    }
  }

  return `پاسخ نامعتبر از دیدار (${status}).`;
}

function unpackList(payload: unknown): { list: unknown[]; total: number } {
  if (Array.isArray(payload)) {
    return { list: payload, total: payload.length };
  }

  if (!isRecord(payload)) {
    return { list: [], total: 0 };
  }

  const response = payload.Response;

  if (Array.isArray(response)) {
    return { list: response, total: response.length };
  }

  if (isRecord(response) && Array.isArray(response.List)) {
    return {
      list: response.List,
      total: Number(response.TotalCount) || response.List.length,
    };
  }

  if (Array.isArray(payload.List)) {
    return {
      list: payload.List,
      total: Number(payload.TotalCount) || payload.List.length,
    };
  }

  return { list: [], total: 0 };
}

async function requestDidar(apiKey: string, path: string, method: string, body?: unknown): Promise<unknown> {
  const url = new URL(`${DIDAR_API_BASE}/${String(path).replace(/^\//, "")}`);
  url.searchParams.set("apikey", apiKey);

  const headers: Record<string, string> = { Accept: "application/json" };
  const options: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(url, options);
  } catch {
    throw new HttpError("اتصال به دیدار برقرار نشد.", 502);
  }

  const text = await res.text();
  let payload: unknown = null;

  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      throw new HttpError(didarErrorMessage(null, res.status), 502);
    }
  }

  if (!res.ok || (isRecord(payload) && payload.Success === false)) {
    throw new HttpError(didarErrorMessage(payload, res.status), 502);
  }

  return payload;
}

async function fetchPages(
  apiKey: string,
  path: string,
  bodyForFrom: (from: number) => unknown,
  pageSize: number
): Promise<unknown[]> {
  const firstPayload = await requestDidar(apiKey, path, "POST", bodyForFrom(0));
  const first = unpackList(firstPayload);
  const rows = [...first.list];
  const total = first.total || first.list.length;

  while (rows.length < total) {
    const page = unpackList(await requestDidar(apiKey, path, "POST", bodyForFrom(rows.length)));
    if (!page.list.length) {
      break;
    }

    rows.push(...page.list);
    if (page.list.length < pageSize) {
      break;
    }
  }

  return rows;
}

async function upsertDidarDocuments(
  model: Model<DidarRecord>,
  rows: unknown[],
  syncedAt: Date,
  options?: { preserveKeys?: readonly string[]; defaultsOnInsert?: Record<string, unknown> }
): Promise<number> {
  const docs = uniqueById(rows.map(toDidarDocument));

  if (rows.length && !docs.length) {
    throw new HttpError("پاسخ دیدار شناسه رکورد نداشت.", 502);
  }

  if (!docs.length) {
    return 0;
  }

  const preserve = new Set(options?.preserveKeys || []);

  await model.bulkWrite(
    docs.map((doc) => {
      const { createdAt: _createdAt, ...rest } = doc as DidarRecord & { createdAt?: Date };
      const next: Record<string, unknown> = { ...rest, syncedAt, updatedAt: syncedAt };
      for (const key of preserve) {
        delete next[key];
      }
      return {
        updateOne: {
          filter: { Id: doc.Id },
          update: {
            $set: next,
            $setOnInsert: { createdAt: syncedAt, ...(options?.defaultsOnInsert || {}) },
          },
          upsert: true,
        },
      };
    }),
    { ordered: false }
  );

  return docs.length;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function replaceDidarCollection(model: Model<DidarRecord>, rows: unknown[]): Promise<number> {
  const docs = uniqueById(rows.map(toDidarDocument));

  if (rows.length && !docs.length) {
    throw new HttpError("پاسخ دیدار شناسه رکورد نداشت.", 502);
  }

  await model.deleteMany({});

  if (docs.length) {
    await model.collection.insertMany(docs, { ordered: false });
  }

  return docs.length;
}

async function requireDidarApiKey(): Promise<string> {
  const apiKey = await getDidarApiKey();

  if (!apiKey) {
    throw new HttpError("ابتدا کلید API دیدار را ذخیره کنید.", 400);
  }

  return apiKey;
}

export async function syncDidarUsers(): Promise<{ count: number }> {
  const apiKey = await requireDidarApiKey();
  const rawUsers = await fetchPages(apiKey, "User/List", (from) => ({ From: from, Limit: PAGE_SIZE }), PAGE_SIZE);
  const count = await replaceDidarCollection(DidarUser, rawUsers);
  await recordDidarSync(count);
  return { count };
}

export async function syncDidarCompanies(): Promise<{ count: number }> {
  const apiKey = await requireDidarApiKey();
  const rawRows = await fetchPages(
    apiKey,
    "contact/CompanySearch",
    (from) => ({
      Criteria: CONTACT_SEARCH_CRITERIA,
      From: from,
      Limit: COMPANY_PAGE_SIZE,
    }),
    COMPANY_PAGE_SIZE
  );
  const count = await replaceDidarCollection(DidarCompany, rawRows);
  await recordDidarCompanySync(count);
  return { count };
}

function productSearchBody(from: number) {
  return {
    Criteria: { Keywords: "" },
    From: from,
    Limit: PRODUCT_PAGE_SIZE,
  };
}

export async function syncDidarProducts(): Promise<{ count: number }> {
  const apiKey = await requireDidarApiKey();
  let rawRows: unknown[];
  try {
    rawRows = await fetchPages(apiKey, "Product/Search", productSearchBody, PRODUCT_PAGE_SIZE);
  } catch (err) {
    if (!(err instanceof HttpError) || !/وجود ندارد/.test(err.message)) {
      throw err;
    }
    rawRows = await fetchPages(apiKey, "product/search", productSearchBody, PRODUCT_PAGE_SIZE);
  }
  const count = await replaceDidarCollection(DidarProduct, rawRows);
  await recordDidarProductSync(count);
  return { count };
}

function unpackId(payload: unknown): string {
  if (!isRecord(payload)) {
    return "";
  }

  const response = payload.Response;
  if (isRecord(response)) {
    const nested = response.Id ?? response.id ?? response.DealId;
    if (nested != null && String(nested).trim()) {
      return String(nested).trim();
    }
  }

  const direct = payload.Id ?? payload.id ?? payload.DealId;
  return direct == null ? "" : String(direct).trim();
}

export async function saveDidarDeal(deal: Record<string, unknown>): Promise<{ id: string }> {
  const apiKey = await requireDidarApiKey();
  const body = { Deal: deal };
  let payload: unknown;
  try {
    payload = await requestDidar(apiKey, "Deal/Save", "POST", body);
  } catch (err) {
    if (!(err instanceof HttpError) || !/وجود ندارد/.test(err.message)) {
      throw err;
    }
    payload = await requestDidar(apiKey, "deal/save", "POST", body);
  }

  const id = unpackId(payload);
  if (!id) {
    throw new HttpError("دیدار شناسه معامله را برنگرداند.", 502);
  }

  return { id };
}

let customerSyncRunning = false;

export type DidarSyncProgress = {
  running: boolean;
  upserted: number;
  total: number;
  message: string;
  error: string;
  done: boolean;
};

let customerProgress: DidarSyncProgress = {
  running: false,
  upserted: 0,
  total: 0,
  message: "",
  error: "",
  done: false,
};

function setCustomerProgress(patch: Partial<DidarSyncProgress>): DidarSyncProgress {
  customerProgress = { ...customerProgress, ...patch };
  return { ...customerProgress };
}

export function getCustomerSyncProgress(): DidarSyncProgress {
  return { ...customerProgress };
}

export function startCustomerSync(): DidarSyncProgress {
  if (!customerProgress.running) {
    setCustomerProgress({
      running: true,
      upserted: 0,
      total: 0,
      message: "شروع سینک...",
      error: "",
      done: false,
    });
    void syncDidarCustomers().catch(() => undefined);
  }

  return getCustomerSyncProgress();
}

export async function syncDidarCustomers(): Promise<{ count: number }> {
  if (customerSyncRunning) {
    throw new HttpError("سینک مشتریان در حال انجام است. کمی بعد دوباره تلاش کنید.", 429);
  }

  customerSyncRunning = true;
  setCustomerProgress({
    running: true,
    upserted: 0,
    total: 0,
    message: "در حال اتصال به دیدار...",
    error: "",
    done: false,
  });

  try {
    const apiKey = await requireDidarApiKey();
    const syncedAt = new Date();
    let from = 0;
    let total = Number.POSITIVE_INFINITY;
    let upserted = 0;

    while (from < total) {
      if (from > 0) {
        setCustomerProgress({
          message: `توقف ۵ ثانیه‌ای — ${upserted.toLocaleString("fa-IR")} از ${total.toLocaleString("fa-IR")} مشتری ذخیره شد.`,
        });
        await sleep(CUSTOMER_PAGE_DELAY_MS);
      }

      setCustomerProgress({
        message: from === 0 ? "در حال دریافت اولین دسته از دیدار..." : "در حال دریافت دسته بعد...",
      });

      const payload = await requestDidar(apiKey, "contact/PersonSearch", "POST", {
        Criteria: CONTACT_SEARCH_CRITERIA,
        From: from,
        Limit: CUSTOMER_PAGE_SIZE,
      });
      const page = unpackList(payload);
      total = page.total || from + page.list.length;
      const pageIds = uniqueById(page.list.map(toDidarDocument)).map((doc) => doc.Id);
      upserted += await upsertDidarDocuments(DidarCustomer, page.list, syncedAt, {
        preserveKeys: CUSTOMER_LOCAL_KEYS,
        defaultsOnInsert: { CanAccessToPanel: false },
      });
      await ensureCustomerCredentialsForIds(pageIds);

      setCustomerProgress({
        upserted,
        total: Number.isFinite(total) ? total : upserted,
        message: `${upserted.toLocaleString("fa-IR")} از ${Number(total).toLocaleString("fa-IR")} مشتری ذخیره شد.`,
      });

      if (!page.list.length || page.list.length < CUSTOMER_PAGE_SIZE) {
        break;
      }

      from += page.list.length;
    }

    await recordDidarCustomerSync(upserted);
    setCustomerProgress({
      running: false,
      done: true,
      upserted,
      total: Number.isFinite(total) ? total : upserted,
      message: `${upserted.toLocaleString("fa-IR")} مشتری با موفقیت سینک شد.`,
    });
    return { count: upserted };
  } catch (err) {
    const message = err instanceof Error ? err.message : "سینک مشتریان با دیدار انجام نشد.";
    setCustomerProgress({
      running: false,
      done: true,
      error: message,
      message,
    });
    throw err;
  } finally {
    customerSyncRunning = false;
    if (customerProgress.running) {
      setCustomerProgress({ running: false, done: true });
    }
  }
}
