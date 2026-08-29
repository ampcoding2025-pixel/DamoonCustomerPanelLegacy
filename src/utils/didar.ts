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
const CUSTOMER_PAGE_SIZE = 50;
const PRODUCT_LIST_TIMEOUT_MS = 90000;
const PAGE_DELAY_MS = 5000;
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
  const value =
    row.Id ?? row.id ?? row.ID ?? row.InvoiceId ?? row.PaymentId ?? row.QuoteId ?? row.ProductId ?? row.UserId ?? row.CompanyId ?? row.ContactId ?? row.DealId;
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
        if (/PipelineStageId could not be null/i.test(text)) {
          return "مرحله کاریز معامله در دیدار خالی است.";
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

  if (isRecord(response)) {
    for (const key of ["List", "Products", "Deals", "Invoices", "Quotes", "AccountingInvoices", "Items", "Data"]) {
      const list = response[key];
      if (Array.isArray(list)) {
        return {
          list,
          total: Number(response.TotalCount ?? response.Total) || list.length,
        };
      }
    }
  }

  if (Array.isArray(payload.List)) {
    return {
      list: payload.List,
      total: Number(payload.TotalCount) || payload.List.length,
    };
  }

  return { list: [], total: 0 };
}

async function requestDidar(apiKey: string, path: string, method: string, body?: unknown, timeoutMs = FETCH_TIMEOUT_MS): Promise<unknown> {
  const url = new URL(`${DIDAR_API_BASE}/${String(path).replace(/^\//, "")}`);
  url.searchParams.set("apikey", apiKey);

  const headers: Record<string, string> = { Accept: "application/json" };
  const options: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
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

async function requireDidarApiKey(): Promise<string> {
  const apiKey = await getDidarApiKey();

  if (!apiKey) {
    throw new HttpError("ابتدا کلید API دیدار را ذخیره کنید.", 400);
  }

  return apiKey;
}

function unpackId(payload: unknown): string {
  if (typeof payload === "string" && payload.trim()) {
    return payload.trim();
  }

  if (!isRecord(payload)) {
    return "";
  }

  if (typeof payload.Response === "string" && payload.Response.trim()) {
    return payload.Response.trim();
  }

  const response = payload.Response;
  if (isRecord(response)) {
    const nestedDeal = isRecord(response.Deal) ? response.Deal : null;
    const nestedContact = isRecord(response.Contact) ? response.Contact : null;
    const nested =
      response.Id ??
      response.id ??
      response.DealId ??
      response.ContactId ??
      nestedDeal?.Id ??
      nestedDeal?.id ??
      nestedContact?.Id ??
      nestedContact?.id;
    if (nested != null && String(nested).trim()) {
      return String(nested).trim();
    }
  }

  const deal = isRecord(payload.Deal) ? payload.Deal : null;
  const contact = isRecord(payload.Contact) ? payload.Contact : null;
  const direct =
    payload.Id ?? payload.id ?? payload.DealId ?? payload.ContactId ?? deal?.Id ?? deal?.id ?? contact?.Id ?? contact?.id;
  return direct == null ? "" : String(direct).trim();
}

const LOCAL_CONTACT_KEYS = new Set([
  "_id",
  "__v",
  "createdAt",
  "updatedAt",
  "syncedAt",
  "username",
  "password",
  "passwordHash",
  "CanAccessToPanel",
  "lastPanelLogin",
  "accountProfile",
]);

function contactPayloadFromRecord(record: Record<string, unknown>): Record<string, unknown> {
  const contact = cloneRow(record);
  for (const key of LOCAL_CONTACT_KEYS) {
    delete contact[key];
  }
  delete contact.CanDelete;
  delete contact.CanEdit;
  return contact;
}

function segmentIdsFromContact(contact: Record<string, unknown>): string[] {
  const segments = contact.Segments;
  if (!Array.isArray(segments)) {
    return [];
  }

  return segments
    .map((item) => (isRecord(item) && item.Id != null ? String(item.Id).trim() : ""))
    .filter(Boolean);
}

function applyContactAddress(contact: Record<string, unknown>, address: string): void {
  contact.Address = address;
  const existing = contact.Addresses;

  if (!isRecord(existing) || !Array.isArray(existing.KeyValues)) {
    if (address) {
      contact.Addresses = {
        KeyValues: [{ Key: "آدرس", Value: address, Title: "آدرس" }],
      };
    }
    return;
  }

  const first = existing.KeyValues.find((item) => isRecord(item));
  if (isRecord(first)) {
    first.Value = address;
    return;
  }

  if (address) {
    existing.KeyValues.push({ Key: "آدرس", Value: address, Title: "آدرس" });
  }
}

export type DidarPersonProfile = {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  workPhone: string;
  city: string;
  address: string;
};

export async function saveDidarContact(contact: Record<string, unknown>): Promise<{ id: string }> {
  const apiKey = await requireDidarApiKey();
  const id = didarRowId(contact);
  if (!id) {
    throw new HttpError("شناسه مخاطب دیدار پیدا نشد.", 400);
  }

  const payloadContact = contactPayloadFromRecord(contact);
  payloadContact.Id = id;
  if (!payloadContact.Type) {
    payloadContact.Type = "Person";
  }

  const body: Record<string, unknown> = { Contact: payloadContact };
  const segmentIds = segmentIdsFromContact(payloadContact);
  if (segmentIds.length) {
    body.SegmentIds = segmentIds;
  }

  let payload: unknown;
  try {
    payload = await requestDidar(apiKey, "contact/save", "POST", body);
  } catch (err) {
    if (!(err instanceof HttpError) || !/وجود ندارد/.test(err.message)) {
      throw err;
    }
    payload = await requestDidar(apiKey, "Contact/Save", "POST", body);
  }

  return { id: unpackId(payload) || id };
}

export async function updateDidarPersonProfile(
  didarId: string,
  profile: DidarPersonProfile,
  existing?: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const id = String(didarId || "").trim();
  if (!id) {
    throw new HttpError("شناسه مشتری در دیدار پیدا نشد.", 400);
  }

  const base = existing ? contactPayloadFromRecord(existing) : { Id: id, Type: "Person" };
  const displayName = `${profile.firstName} ${profile.lastName}`.trim();
  const next: Record<string, unknown> = {
    ...base,
    Id: id,
    Type: base.Type || "Person",
    FirstName: profile.firstName,
    LastName: profile.lastName,
    DisplayName: displayName || String(base.DisplayName || ""),
    Email: profile.email,
    MobilePhone: profile.mobile,
    WorkPhone: profile.workPhone,
    CityTitle: profile.city,
    Address: profile.address,
  };

  if (profile.city !== String(base.CityTitle || "").trim()) {
    next.CityId = "00000000-0000-0000-0000-000000000000";
  }

  applyContactAddress(next, profile.address);
  await saveDidarContact(next);
  return next;
}

export const DIDAR_EMPTY_GUID = "00000000-0000-0000-0000-000000000000";
const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUsableDidarId(value: unknown): string {
  const id = String(value ?? "").trim();
  if (!id || id === DIDAR_EMPTY_GUID || !GUID_PATTERN.test(id)) {
    return "";
  }
  return id;
}

export type DidarPipeline = {
  id: string;
  title: string;
  stages: Array<{ id: string; title: string; index: number }>;
};

type PipelineCache = { at: number; pipelines: DidarPipeline[] };
let pipelineCache: PipelineCache | null = null;

function guidFrom(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const id = isUsableDidarId(record[key]);
    if (id) {
      return id;
    }
  }
  return "";
}

function stageFrom(row: unknown): { id: string; title: string; index: number } | null {
  if (!isRecord(row)) {
    return null;
  }
  const id = guidFrom(row, "Id", "id", "PipelineStageId", "StageId");
  if (!id) {
    return null;
  }
  const index = Number(row.Index ?? row.index);
  return {
    id,
    title: String(row.Title ?? row.title ?? row.Name ?? row.name ?? "").trim(),
    index: Number.isFinite(index) ? index : 0,
  };
}

function asPipeline(row: unknown): DidarPipeline | null {
  if (!isRecord(row)) {
    return null;
  }

  const type = String(row.Type ?? row.type ?? "").trim();
  if (type && !/^deal$/i.test(type)) {
    return null;
  }

  const id = guidFrom(row, "Id", "id", "PipelineId");
  if (!id) {
    return null;
  }

  const bags = [row.Stages, row.stages];
  const seen = new Set<string>();
  const stages: Array<{ id: string; title: string; index: number }> = [];
  for (const bag of bags) {
    const list = Array.isArray(bag) ? bag : isRecord(bag) ? [bag] : [];
    for (const item of list) {
      const stage = stageFrom(item);
      if (!stage || seen.has(stage.id) || stage.id === id) {
        continue;
      }
      seen.add(stage.id);
      stages.push(stage);
    }
  }
  stages.sort((left, right) => left.index - right.index);

  return { id, title: String(row.Title ?? row.title ?? row.Name ?? "").trim(), stages };
}

function unpackPipelines(payload: unknown): DidarPipeline[] {
  const rows = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.Response)
      ? payload.Response
      : unpackList(payload).list;

  return rows.map(asPipeline).filter((item): item is DidarPipeline => Boolean(item));
}

export async function getDidarPipelines(): Promise<DidarPipeline[]> {
  if (pipelineCache && Date.now() - pipelineCache.at < 5 * 60 * 1000 && pipelineCache.pipelines.some((item) => item.stages.length)) {
    return pipelineCache.pipelines;
  }

  const apiKey = await requireDidarApiKey();
  const paths = ["pipeline/list/0", "Pipeline/List/0"];
  let lastError: unknown;
  let pipelines: DidarPipeline[] = [];

  for (const path of paths) {
    try {
      pipelines = unpackPipelines(await requestDidar(apiKey, path, "POST", {}));
      if (pipelines.some((item) => item.stages.length)) {
        break;
      }
    } catch (err) {
      lastError = err;
      if (!(err instanceof HttpError) || !/وجود ندارد/.test(err.message)) {
        throw err;
      }
    }
  }

  if (!pipelines.some((item) => item.stages.length) && lastError instanceof HttpError && !/وجود ندارد/.test(lastError.message)) {
    throw lastError;
  }

  pipelineCache = { at: Date.now(), pipelines };
  return pipelines;
}

export async function pickDefaultDealPipeline(): Promise<{ pipelineId: string; stageId: string; pipelineTitle: string; stageTitle: string }> {
  const all = await getDidarPipelines();
  const pipelines = all.filter((item) => item.stages.some((stage) => isUsableDidarId(stage.id)));
  if (!pipelines.length) {
    const names = all.map((item) => item.title).filter(Boolean).slice(0, 5).join("، ");
    throw new HttpError(
      names ? `کاریز فروش مرحله ندارد (${names}).` : "کاریز فروش در دیدار پیدا نشد.",
      400
    );
  }

  const preferred =
    pipelines.find((item) => /فروش|sales|default|اصلی/i.test(item.title)) ||
    pipelines.find((item) => item.stages.some((stage) => /جدید|new|شروع|lead/i.test(stage.title))) ||
    pipelines[0];
  const stage =
    preferred.stages.find((item) => isUsableDidarId(item.id) && /جدید|new|شروع|lead|درخواست|ارتباط اولیه|مذاکره اولیه/i.test(item.title)) ||
    preferred.stages.find((item) => isUsableDidarId(item.id));

  const pipelineId = isUsableDidarId(preferred.id);
  const stageId = isUsableDidarId(stage?.id);
  if (!pipelineId || !stageId) {
    throw new HttpError("مرحله کاریز فروش در دیدار پیدا نشد.", 400);
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(
      "[didar-pipeline]",
      preferred.title,
      "→",
      stage?.title || stageId,
      `(${all.length} pipeline, ${preferred.stages.length} stage)`
    );
  }

  return {
    pipelineId,
    stageId,
    pipelineTitle: preferred.title,
    stageTitle: stage?.title || "",
  };
}

export async function resolveDidarOwnerId(preferredId = ""): Promise<string> {
  const preferred = String(preferredId || "").trim();
  if (preferred && preferred !== DIDAR_EMPTY_GUID) {
    return preferred;
  }

  const ownerUser =
    (await DidarUser.findOne({ IsOwner: true, IsDisabled: { $ne: true } }).lean()) ||
    (await DidarUser.findOne({ IsDisabled: { $ne: true } }).lean()) ||
    (await DidarUser.findOne({}).lean());
  if (!ownerUser) {
    throw new HttpError("مسئول معامله در دیدار پیدا نشد. ابتدا کاربران را سینک کنید.", 400);
  }

  const record = ownerUser as Record<string, unknown>;
  const id = String(record.UserId ?? record.Id ?? "").trim();
  if (!id || id === DIDAR_EMPTY_GUID) {
    throw new HttpError("مسئول معامله در دیدار شناسه معتبر ندارد.", 400);
  }
  return id;
}

export async function saveDidarDeal(deal: Record<string, unknown>, dealItems?: unknown[]): Promise<{ id: string }> {
  const apiKey = await requireDidarApiKey();
  const stageId = isUsableDidarId(deal.PipelineStageId ?? deal.StageId);
  const pipelineId = isUsableDidarId(deal.PipelineId);
  if (!pipelineId || !stageId) {
    throw new HttpError("مرحله کاریز فروش در دیدار خالی است.", 400);
  }

  delete deal.StageId;
  deal.PipelineId = pipelineId;
  deal.PipelineStageId = stageId;

  const body: Record<string, unknown> = {
    Deal: deal,
    PipelineId: pipelineId,
    PipelineStageId: stageId,
  };
  if (dealItems?.length) {
    body.DealItems = dealItems;
  }

  const encoded = JSON.stringify(body);
  if (!new RegExp(`"PipelineStageId"\\s*:\\s*"${stageId}"`, "i").test(encoded)) {
    throw new HttpError("مرحله کاریز فروش در دیدار خالی است.", 400);
  }

  const nestedDeal = {
    PersonId: deal.PersonId,
    ContactId: deal.ContactId ?? deal.PersonId,
    CompanyId: deal.CompanyId,
    Title: deal.Title,
    Description: deal.Description,
    OwnerId: deal.OwnerId,
    PipelineId: pipelineId,
    PipelineStageId: stageId,
    Price: deal.Price,
    VisibilityType: deal.VisibilityType ?? "Owner",
    Status: deal.Status ?? "Pending",
  };
  const fallback: Record<string, unknown> = { Deal: nestedDeal };
  if (dealItems?.length) {
    fallback.DealItems = dealItems;
  }

  const paths = ["deal/save_v2", "Deal/Save_v2", "deal/save", "Deal/Save"];
  const bodies: Record<string, unknown>[] = [body, fallback];

  let lastError: unknown;
  for (const path of paths) {
    for (const candidate of bodies) {
      try {
        const payload = await requestDidar(apiKey, path, "POST", candidate);
        const id = unpackId(payload);
        if (!id) {
          throw new HttpError("دیدار شناسه معامله را برنگرداند.", 502);
        }
        return { id };
      } catch (err) {
        lastError = err;
        const missing = err instanceof HttpError && /وجود ندارد/.test(err.message);
        const stageMissing = err instanceof HttpError && /کاریز|PipelineStageId/i.test(err.message);
        if (missing) {
          break;
        }
        if (stageMissing) {
          continue;
        }
        throw err;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new HttpError("ثبت معامله در دیدار انجام نشد.", 502);
}

function unpackDeal(payload: unknown): Record<string, unknown> | null {
  return unpackDidarRecord(payload);
}

export function unpackDidarRecord(payload: unknown): Record<string, unknown> | null {
  if (!isRecord(payload)) {
    return null;
  }

  const response = isRecord(payload.Response) ? payload.Response : null;
  const nestedNames = ["Deal", "Contact", "Product", "User", "Person", "Company"] as const;
  const candidates: unknown[] = [];
  if (response) {
    for (const name of nestedNames) {
      if (isRecord(response[name])) {
        candidates.push(response[name]);
      }
    }
    candidates.push(response);
  }
  for (const name of nestedNames) {
    if (isRecord(payload[name])) {
      candidates.push(payload[name]);
    }
  }
  candidates.push(payload);

  for (const item of candidates) {
    if (!isRecord(item)) {
      continue;
    }
    if (
      isUsableDidarId(item.Id ?? item.id ?? item.UserId) ||
      item.Status != null ||
      item.PipelineStageId ||
      item.Title != null ||
      item.DisplayName != null ||
      item.CompanyName != null
    ) {
      return item;
    }
  }

  return null;
}

export async function didarApi(path: string, method: "GET" | "POST" = "POST", body?: unknown): Promise<unknown> {
  const apiKey = await requireDidarApiKey();
  return requestDidar(apiKey, path, method, method === "GET" ? undefined : body ?? {});
}

export async function didarList(path: string, method: "GET" | "POST" = "POST"): Promise<Record<string, unknown>[]> {
  try {
    return unpackList(await didarApi(path, method)).list.filter(isRecord);
  } catch {
    return [];
  }
}

export { upsertDidarDocuments };

export function normalizeDidarDealStatus(value: unknown): string {
  if (value === 0 || value === "0") {
    return "Pending";
  }
  if (value === 1 || value === "1") {
    return "Won";
  }
  if (value === 2 || value === "2") {
    return "Lost";
  }

  const text = String(value ?? "").trim();
  if (!text) {
    return "";
  }
  if (/won|موفق/i.test(text)) {
    return "Won";
  }
  if (/lost|ناموفق/i.test(text)) {
    return "Lost";
  }
  if (/pending|جاری/i.test(text)) {
    return "Pending";
  }
  return text;
}

export async function didarStageTitle(stageId: string): Promise<string> {
  const id = isUsableDidarId(stageId);
  if (!id) {
    return "";
  }

  try {
    const pipelines = await getDidarPipelines();
    for (const pipeline of pipelines) {
      const stage = pipeline.stages.find((item) => item.id.toLowerCase() === id.toLowerCase());
      if (stage?.title) {
        return stage.title;
      }
    }
  } catch {
    return "";
  }

  return "";
}

export async function didarPipelineTitle(pipelineId: string): Promise<string> {
  const id = isUsableDidarId(pipelineId);
  if (!id) {
    return "";
  }

  try {
    const pipelines = await getDidarPipelines();
    return pipelines.find((item) => item.id.toLowerCase() === id.toLowerCase())?.title || "";
  } catch {
    return "";
  }
}

export async function getDidarDeal(dealId: string): Promise<Record<string, unknown> | null> {
  const id = isUsableDidarId(dealId);
  if (!id) {
    return null;
  }

  const apiKey = await requireDidarApiKey();
  const paths = ["deal/getdealdetail", "Deal/GetDealDetail"];
  let lastError: unknown;

  for (const path of paths) {
    try {
      const deal = unpackDeal(await requestDidar(apiKey, path, "POST", { Id: id }));
      if (deal) {
        return deal;
      }
    } catch (err) {
      lastError = err;
      if (!(err instanceof HttpError) || !/وجود ندارد/.test(err.message)) {
        throw err;
      }
    }
  }

  if (lastError) {
    throw lastError instanceof Error ? lastError : new HttpError("جزئیات معامله در دیدار دریافت نشد.", 502);
  }
  return null;
}

const PAYMENT_CACHE_TTL_MS = 45_000;
const paymentCache = new Map<string, { at: number; rows: Record<string, unknown>[] }>();

function tagPaymentRow(row: Record<string, unknown>, dealId: string, index: number): Record<string, unknown> {
  const id = isUsableDidarId(row.Id ?? row.id ?? row.InvoiceId ?? row.PaymentId) || `pay:${dealId}:${index}`;
  return {
    ...row,
    Id: id,
    DealId: isUsableDidarId(row.DealId) || dealId,
  };
}

export function accountingQuoteId(value: unknown): number {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : 0;
}

function unpackAccountingQuote(payload: unknown): Record<string, unknown> | null {
  if (!isRecord(payload)) {
    return null;
  }

  const response = isRecord(payload.Response) ? payload.Response : payload;
  for (const key of ["Quote", "Invoice", "AccountingQuote", "AccountingInvoice"]) {
    if (isRecord(response[key])) {
      return response[key];
    }
  }

  if (accountingQuoteId(response.Id ?? response.id ?? response.ID)) {
    return response;
  }

  return unpackDidarRecord(payload);
}

const ACCOUNTING_CACHE_TTL_MS = 45_000;
const accountingListCache = new Map<string, { at: number; rows: Record<string, unknown>[] }>();
const accountingQuoteCache = new Map<number, { at: number; row: Record<string, unknown> }>();

export async function listDidarAccountingInvoices(
  dealId: string,
  bizDomainId = ""
): Promise<Record<string, unknown>[]> {
  const id = isUsableDidarId(dealId);
  if (!id) {
    return [];
  }

  const cacheKey = id.toLowerCase();
  const cached = accountingListCache.get(cacheKey);
  if (cached && Date.now() - cached.at < ACCOUNTING_CACHE_TTL_MS) {
    return cached.rows.map((row) => ({ ...row }));
  }

  const body = {
    DealId: id,
    BizDomainId: isUsableDidarId(bizDomainId) || "",
    From: 0,
    Limit: 30,
  };
  const paths = ["AccountingInvoice/GetListByDealId", "accountingInvoice/GetListByDealId"];

  for (const path of paths) {
    try {
      const rows = unpackList(await didarApi(path, "POST", body))
        .list.filter(isRecord)
        .filter((row) => row.IsDeleted !== true)
        .map((row) => {
          const quoteId = accountingQuoteId(row.Id ?? row.id ?? row.ID ?? row.QuoteId ?? row.InvoiceId);
          return {
            ...row,
            Id: quoteId ? String(quoteId) : didarRowId(row),
            DealId: isUsableDidarId(row.DealId) || id,
          };
        })
        .filter((row) => row.Id);
      accountingListCache.set(cacheKey, { at: Date.now(), rows });
      return rows.map((row) => ({ ...row }));
    } catch (err) {
      if (err instanceof HttpError && /وجود ندارد/.test(err.message)) {
        continue;
      }
      throw err;
    }
  }

  if (cached) {
    return cached.rows.map((row) => ({ ...row }));
  }
  accountingListCache.set(cacheKey, { at: Date.now(), rows: [] });
  return [];
}

export async function getDidarAccountingQuote(quoteId: number): Promise<Record<string, unknown> | null> {
  const id = accountingQuoteId(quoteId);
  if (!id) {
    return null;
  }

  const cached = accountingQuoteCache.get(id);
  if (cached && Date.now() - cached.at < ACCOUNTING_CACHE_TTL_MS) {
    return { ...cached.row };
  }

  const paths = ["AccountingQuote/GetQuote", "accountingQuote/GetQuote"];
  const bodies = [{ id }, { Id: id }];

  for (const path of paths) {
    for (const body of bodies) {
      try {
        const row = unpackAccountingQuote(await didarApi(path, "POST", body));
        if (row) {
          const next = { ...row, Id: String(accountingQuoteId(row.Id ?? row.id ?? row.ID) || id) };
          accountingQuoteCache.set(id, { at: Date.now(), row: next });
          return { ...next };
        }
      } catch (err) {
        if (err instanceof HttpError && /وجود ندارد/.test(err.message)) {
          break;
        }
      }
    }
  }

  return cached ? { ...cached.row } : null;
}

export async function listDidarPayments(dealId: string): Promise<Record<string, unknown>[]> {
  const id = isUsableDidarId(dealId);
  if (!id) {
    return [];
  }

  const cached = paymentCache.get(id.toLowerCase());
  if (cached && Date.now() - cached.at < PAYMENT_CACHE_TTL_MS) {
    return cached.rows.map((row) => ({ ...row }));
  }

  try {
    const rows = unpackList(await didarApi("Payment/GetPayments", "POST", { DealId: id })).list.filter(isRecord).map((row, index) => tagPaymentRow(row, id, index));
    paymentCache.set(id.toLowerCase(), { at: Date.now(), rows });
    return rows.map((row) => ({ ...row }));
  } catch {
    if (cached) {
      return cached.rows.map((row) => ({ ...row }));
    }
    paymentCache.set(id.toLowerCase(), { at: Date.now(), rows: [] });
    return [];
  }
}

export async function searchDidarDealsByContact(contactId: string): Promise<Record<string, unknown>[]> {
  const id = isUsableDidarId(contactId);
  if (!id) {
    return [];
  }

  const apiKey = await requireDidarApiKey();
  const body = {
    Criteria: {
      ContactIds: [id],
      Status: -1,
      SearchFromTime: "1930-01-01T00:00:00.000Z",
      SearchToTime: "9999-12-01T00:00:00.000Z",
    },
    From: 0,
    Limit: 50,
  };
  const paths = ["deal/search_v2", "Deal/Search_v2", "deal/search", "Deal/Search"];

  for (const path of paths) {
    try {
      return unpackList(await requestDidar(apiKey, path, "POST", body)).list
        .map((item) => unpackDeal(item) ?? (isRecord(item) ? item : null))
        .filter((item): item is Record<string, unknown> => Boolean(item));
    } catch {
      /* try the next known Didar search path */
    }
  }

  return [];
}

export type DidarSyncKind = "users" | "companies" | "customers" | "products";

export type DidarSyncProgress = {
  running: boolean;
  upserted: number;
  total: number;
  message: string;
  error: string;
  done: boolean;
};

function blankProgress(): DidarSyncProgress {
  return {
    running: false,
    upserted: 0,
    total: 0,
    message: "",
    error: "",
    done: false,
  };
}

const syncJobs: Record<DidarSyncKind, { busy: boolean; progress: DidarSyncProgress }> = {
  users: { busy: false, progress: blankProgress() },
  companies: { busy: false, progress: blankProgress() },
  customers: { busy: false, progress: blankProgress() },
  products: { busy: false, progress: blankProgress() },
};

function setSyncProgress(kind: DidarSyncKind, patch: Partial<DidarSyncProgress>): DidarSyncProgress {
  const job = syncJobs[kind];
  job.progress = { ...job.progress, ...patch };
  return { ...job.progress };
}

export function getDidarSyncProgress(kind: DidarSyncKind): DidarSyncProgress {
  return { ...syncJobs[kind].progress };
}

export function startDidarSync(kind: DidarSyncKind): DidarSyncProgress {
  if (!syncJobs[kind].progress.running) {
    setSyncProgress(kind, {
      running: true,
      upserted: 0,
      total: 0,
      message: "شروع سینک...",
      error: "",
      done: false,
    });
    void runDidarSync(kind).catch(() => undefined);
  }

  return getDidarSyncProgress(kind);
}

async function runDidarSync(kind: DidarSyncKind): Promise<{ count: number }> {
  if (kind === "users") {
    return syncDidarUsers();
  }
  if (kind === "companies") {
    return syncDidarCompanies();
  }
  if (kind === "products") {
    return syncDidarProducts();
  }
  return syncDidarCustomers();
}

async function runPagedDidarSync(options: {
  kind: DidarSyncKind;
  noun: string;
  pageSize: number;
  delayMs: number;
  fetchPage: (apiKey: string, from: number) => Promise<unknown>;
  model: Model<DidarRecord>;
  preserveKeys?: readonly string[];
  defaultsOnInsert?: Record<string, unknown>;
  afterPage?: (ids: string[]) => Promise<unknown>;
  record: (count: number) => Promise<void>;
}): Promise<{ count: number }> {
  const job = syncJobs[options.kind];
  if (job.busy) {
    throw new HttpError(`سینک ${options.noun} در حال انجام است. کمی بعد دوباره تلاش کنید.`, 429);
  }

  job.busy = true;
  setSyncProgress(options.kind, {
    running: true,
    upserted: 0,
    total: 0,
    message: "در حال اتصال به دیدار...",
    error: "",
    done: false,
  });

  const delaySeconds = Math.round(options.delayMs / 1000).toLocaleString("fa-IR");

  try {
    const apiKey = await requireDidarApiKey();
    const syncedAt = new Date();
    let from = 0;
    let total = Number.POSITIVE_INFINITY;
    let upserted = 0;

    while (from < total) {
      if (from > 0) {
        setSyncProgress(options.kind, {
          message: `توقف ${delaySeconds} ثانیه‌ای — ${upserted.toLocaleString("fa-IR")} از ${total.toLocaleString("fa-IR")} ${options.noun} ذخیره شد.`,
        });
        await sleep(options.delayMs);
      }

      setSyncProgress(options.kind, {
        message: from === 0 ? "در حال دریافت اولین دسته از دیدار..." : "در حال دریافت دسته بعد...",
      });

      const page = unpackList(await options.fetchPage(apiKey, from));
      total = page.total || from + page.list.length;
      const pageIds = uniqueById(page.list.map(toDidarDocument)).map((doc) => doc.Id);
      upserted += await upsertDidarDocuments(options.model, page.list, syncedAt, {
        preserveKeys: options.preserveKeys,
        defaultsOnInsert: options.defaultsOnInsert,
      });
      if (options.afterPage) {
        await options.afterPage(pageIds);
      }

      setSyncProgress(options.kind, {
        upserted,
        total: Number.isFinite(total) ? total : upserted,
        message: `${upserted.toLocaleString("fa-IR")} از ${Number(total).toLocaleString("fa-IR")} ${options.noun} ذخیره شد.`,
      });

      if (!page.list.length || page.list.length < options.pageSize) {
        break;
      }

      from += page.list.length;
    }

    await options.record(upserted);
    setSyncProgress(options.kind, {
      running: false,
      done: true,
      upserted,
      total: Number.isFinite(total) ? total : upserted,
      message: `${upserted.toLocaleString("fa-IR")} ${options.noun} با موفقیت سینک شد.`,
    });
    return { count: upserted };
  } catch (err) {
    const message = err instanceof Error ? err.message : `سینک ${options.noun} با دیدار انجام نشد.`;
    setSyncProgress(options.kind, {
      running: false,
      done: true,
      error: message,
      message,
    });
    throw err;
  } finally {
    job.busy = false;
    if (job.progress.running) {
      setSyncProgress(options.kind, { running: false, done: true });
    }
  }
}

function tagDidarProduct(row: unknown): Record<string, unknown> {
  const data = cloneRow(row);
  const category = isRecord(data.Category) ? data.Category : null;
  if (category) {
    data.CategoryTitle = String(category.Title ?? category.Name ?? "").trim();
    data.ProductCategoryId = String(category.Id ?? "").trim();
  }
  data.source = "didar";
  return data;
}

export async function syncDidarProducts(): Promise<{ count: number }> {
  return runPagedDidarSync({
    kind: "products",
    noun: "محصول",
    pageSize: 20_000,
    delayMs: 0,
    model: DidarProduct,
    record: recordDidarProductSync,
    fetchPage: async (apiKey) => {
      const paths = ["product/GetProductsList", "Product/GetProductsList"];
      let lastError: unknown;
      for (const path of paths) {
        try {
          const payload = await requestDidar(apiKey, path, "POST", {}, PRODUCT_LIST_TIMEOUT_MS);
          const page = unpackList(payload);
          return {
            Response: {
              List: page.list.map(tagDidarProduct),
              TotalCount: page.total || page.list.length,
            },
          };
        } catch (err) {
          lastError = err;
          if (!(err instanceof HttpError) || !/وجود ندارد/.test(err.message)) {
            throw err;
          }
        }
      }
      throw lastError instanceof Error ? lastError : new HttpError("فهرست محصولات دیدار دریافت نشد.", 502);
    },
  });
}

export async function syncDidarUsers(): Promise<{ count: number }> {
  return runPagedDidarSync({
    kind: "users",
    noun: "کاربر",
    pageSize: PAGE_SIZE,
    delayMs: PAGE_DELAY_MS,
    model: DidarUser,
    record: recordDidarSync,
    fetchPage: (apiKey, from) => requestDidar(apiKey, "User/List", "POST", { From: from, Limit: PAGE_SIZE }),
  });
}

export async function syncDidarCompanies(): Promise<{ count: number }> {
  return runPagedDidarSync({
    kind: "companies",
    noun: "شرکت",
    pageSize: COMPANY_PAGE_SIZE,
    delayMs: PAGE_DELAY_MS,
    model: DidarCompany,
    record: recordDidarCompanySync,
    fetchPage: (apiKey, from) =>
      requestDidar(apiKey, "contact/CompanySearch", "POST", {
        Criteria: CONTACT_SEARCH_CRITERIA,
        From: from,
        Limit: COMPANY_PAGE_SIZE,
      }),
  });
}

export async function syncDidarCustomers(): Promise<{ count: number }> {
  return runPagedDidarSync({
    kind: "customers",
    noun: "مشتری",
    pageSize: CUSTOMER_PAGE_SIZE,
    delayMs: PAGE_DELAY_MS,
    model: DidarCustomer,
    preserveKeys: CUSTOMER_LOCAL_KEYS,
    defaultsOnInsert: { CanAccessToPanel: false },
    afterPage: ensureCustomerCredentialsForIds,
    record: recordDidarCustomerSync,
    fetchPage: (apiKey, from) =>
      requestDidar(apiKey, "contact/PersonSearch", "POST", {
        Criteria: CONTACT_SEARCH_CRITERIA,
        From: from,
        Limit: CUSTOMER_PAGE_SIZE,
      }),
  });
}

export function getCustomerSyncProgress(): DidarSyncProgress {
  return getDidarSyncProgress("customers");
}

export function startCustomerSync(): DidarSyncProgress {
  return startDidarSync("customers");
}
