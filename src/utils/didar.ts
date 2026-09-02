import type { Model } from "mongoose";
import { DidarUser } from "../models/didar-user";
import { DidarCompany } from "../models/didar-company";
import { DidarCustomer } from "../models/didar-customer";
import { DidarProduct } from "../models/didar-product";
import { DidarDeal } from "../models/didar-deal";
import type { DidarRecord } from "../models/didar-user";
import type { DidarPersonProfile, DidarPipeline, DidarSyncKind, DidarSyncProgress } from "@/types/didar";
import { GetDidarApiKey, RecordDidarSync, RecordDidarCompanySync, RecordDidarCustomerSync, RecordDidarProductSync, RecordDidarDealSync } from "./settings";

export type { DidarPersonProfile, DidarPipeline, DidarSyncKind, DidarSyncProgress } from "@/types/didar";
import { HttpError } from "./http-error";
import { CUSTOMER_LOCAL_KEYS, EnsureCustomerCredentialsForIds } from "./customer-access";
import { EXPERT_LOCAL_KEYS, EnsureExpertCredentialsForIds } from "./expert-access";
import { CacheRemember } from "./cache";
import { SyncPurchaseRequestsAfterDealSync } from "./purchase-sync";

const DIDAR_API_BASE = "https://app.didar.me/api";
const SYNC_FETCH_LIMIT = 50_000;
const SYNC_REQUEST_TIMEOUT_MS = 120_000;
const PRODUCT_LIST_TIMEOUT_MS = 90000;
const FETCH_TIMEOUT_MS = 25000;
const DEAL_SEARCH_PATHS = ["deal/search_v2", "Deal/Search_v2", "deal/search", "Deal/Search"] as const;

let cachedDealSearchPath: (typeof DEAL_SEARCH_PATHS)[number] | null = null;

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

async function UpsertDidarDocuments(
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
  const apiKey = await GetDidarApiKey();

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

  if (typeof payload.Response === "number" && Number.isFinite(payload.Response)) {
    return String(payload.Response);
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

export async function SaveDidarContact(contact: Record<string, unknown>): Promise<{ id: string }> {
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

export async function UpdateDidarPersonProfile(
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
  await SaveDidarContact(next);
  return next;
}

export const DidarEmptyGuid = "00000000-0000-0000-0000-000000000000";
const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function IsUsableDidarId(value: unknown): string {
  const id = String(value ?? "").trim();
  if (!id || id === DidarEmptyGuid || !GUID_PATTERN.test(id)) {
    return "";
  }
  return id;
}

export const DidarAppOrigin = "https://app.didar.me";

export function BuildDidarDealUrl(dealId: string): string {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return "";
  }
  return `${DidarAppOrigin}/deal/${id}`;
}

function guidFrom(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const id = IsUsableDidarId(record[key]);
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

export async function GetDidarPipelines(): Promise<DidarPipeline[]> {
  return CacheRemember("didar:pipelines", async () => {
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

    return pipelines;
  });
}

export async function PickDefaultDealPipeline(): Promise<{ pipelineId: string; stageId: string; pipelineTitle: string; stageTitle: string }> {
  const all = await GetDidarPipelines();
  const pipelines = all.filter((item) => item.stages.some((stage) => IsUsableDidarId(stage.id)));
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
    preferred.stages.find((item) => IsUsableDidarId(item.id) && /جدید|new|شروع|lead|درخواست|ارتباط اولیه|مذاکره اولیه/i.test(item.title)) ||
    preferred.stages.find((item) => IsUsableDidarId(item.id));

  const pipelineId = IsUsableDidarId(preferred.id);
  const stageId = IsUsableDidarId(stage?.id);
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

export async function ResolveDidarOwnerId(preferredId = ""): Promise<string> {
  const preferred = String(preferredId || "").trim();
  if (preferred && preferred !== DidarEmptyGuid) {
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
  if (!id || id === DidarEmptyGuid) {
    throw new HttpError("مسئول معامله در دیدار شناسه معتبر ندارد.", 400);
  }
  return id;
}

export async function SaveDidarDeal(deal: Record<string, unknown>, dealItems?: unknown[]): Promise<{ id: string }> {
  const apiKey = await requireDidarApiKey();
  const stageId = IsUsableDidarId(deal.PipelineStageId ?? deal.StageId);
  const pipelineId = IsUsableDidarId(deal.PipelineId);
  if (!pipelineId || !stageId) {
    throw new HttpError("مرحله کاریز فروش در دیدار خالی است.", 400);
  }

  delete deal.StageId;
  deal.PipelineId = pipelineId;
  deal.PipelineStageId = stageId;
  const existingId = IsUsableDidarId(deal.Id ?? deal.id);
  if (existingId) {
    deal.Id = existingId;
  }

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

  const nestedDeal: Record<string, unknown> = {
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
  if (existingId) {
    nestedDeal.Id = existingId;
  }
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
  return unpackDealRecord(payload);
}

function asDealRow(item: unknown): Record<string, unknown> | null {
  const unpacked = unpackDeal(item);
  if (unpacked && isDealSearchRow(unpacked)) {
    return unpacked;
  }
  if (isRecord(item) && isDealSearchRow(item)) {
    return item;
  }
  return null;
}

function isDealSearchRow(row: Record<string, unknown>): boolean {
  if (isRecord(row.Deal) && IsUsableDidarId((row.Deal as Record<string, unknown>).Id ?? row.Id)) {
    return true;
  }
  if (IsUsableDidarId(row.PipelineStageId) || IsUsableDidarId(row.PipelineId)) {
    return true;
  }
  const type = String(row.Type ?? row._Type ?? "");
  if (/person|company/i.test(type)) {
    return false;
  }
  return row.Title != null && (row.ContactId != null || row.PersonId != null || row.Price != null || row.FinalAdjustmentPrice != null);
}

function unpackDealRecord(payload: unknown): Record<string, unknown> | null {
  if (!isRecord(payload)) {
    return null;
  }

  const response = isRecord(payload.Response) ? payload.Response : payload;
  if (isRecord(response.Deal)) {
    const merged = { ...response, ...response.Deal };
    const id = IsUsableDidarId(response.Deal.Id ?? merged.Id ?? merged.id);
    if (id) {
      merged.Id = id;
    }
    return merged;
  }

  if (isDealSearchRow(response)) {
    const id = IsUsableDidarId(response.Id ?? response.id);
    return id ? { ...response, Id: id } : response;
  }

  const unpacked = UnpackDidarRecord(payload);
  if (unpacked && isDealSearchRow(unpacked)) {
    return unpacked;
  }
  return isDealSearchRow(payload) ? payload : null;
}

export function UnpackDidarRecord(payload: unknown): Record<string, unknown> | null {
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
      IsUsableDidarId(item.Id ?? item.id ?? item.UserId) ||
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

export async function DidarApi(path: string, method: "GET" | "POST" = "POST", body?: unknown): Promise<unknown> {
  const apiKey = await requireDidarApiKey();
  return requestDidar(apiKey, path, method, method === "GET" ? undefined : body ?? {});
}

export async function DidarList(path: string, method: "GET" | "POST" = "POST"): Promise<Record<string, unknown>[]> {
  try {
    return unpackList(await DidarApi(path, method)).list.filter(isRecord);
  } catch {
    return [];
  }
}

export { UpsertDidarDocuments };

export function NormalizeDidarDealStatus(value: unknown): string {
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

export async function DidarStageTitle(stageId: string): Promise<string> {
  const id = IsUsableDidarId(stageId);
  if (!id) {
    return "";
  }

  try {
    const pipelines = await GetDidarPipelines();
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

export async function DidarPipelineTitle(pipelineId: string): Promise<string> {
  const id = IsUsableDidarId(pipelineId);
  if (!id) {
    return "";
  }

  try {
    const pipelines = await GetDidarPipelines();
    return pipelines.find((item) => item.id.toLowerCase() === id.toLowerCase())?.title || "";
  } catch {
    return "";
  }
}

async function fetchDidarDealFromApi(dealId: string): Promise<Record<string, unknown> | null> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return null;
  }

  const apiKey = await requireDidarApiKey();
  const paths = ["deal/getdealdetail", "Deal/GetDealDetail"];
  let lastError: unknown;

  for (const path of paths) {
    try {
      const deal = unpackDeal(await requestDidar(apiKey, path, "POST", { Id: id }));
      if (deal && isDealSearchRow(deal)) {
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

export async function GetDidarDealLive(dealId: string): Promise<Record<string, unknown> | null> {
  return fetchDidarDealFromApi(dealId);
}

export async function GetDidarDealSynced(dealId: string): Promise<Record<string, unknown> | null> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return null;
  }

  const row = await DidarDeal.findOne({ Id: id }).lean();
  return row ? (row as Record<string, unknown>) : null;
}

export async function GetDidarDeal(dealId: string): Promise<Record<string, unknown> | null> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return null;
  }

  return CacheRemember(`didar:deal:v2:${id.toLowerCase()}`, () => fetchDidarDealFromApi(id));
}

export async function ListDidarAccountingInvoices(
  dealId: string,
  bizDomainId = ""
): Promise<Record<string, unknown>[]> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return [];
  }

  return CacheRemember(`didar:invoices:${id.toLowerCase()}`, async () => {
    const body = {
      DealId: id,
      BizDomainId: IsUsableDidarId(bizDomainId) || "",
      From: 0,
      Limit: 30,
    };
    const paths = ["AccountingInvoice/GetListByDealId", "accountingInvoice/GetListByDealId"];

    for (const path of paths) {
      try {
        return unpackList(await DidarApi(path, "POST", body))
          .list.filter(isRecord)
          .filter((row) => row.IsDeleted !== true)
          .map((row) => {
            const quoteId = AccountingQuoteId(row.Id ?? row.id ?? row.ID ?? row.QuoteId ?? row.InvoiceId);
            return {
              ...row,
              Id: quoteId ? String(quoteId) : didarRowId(row),
              DealId: IsUsableDidarId(row.DealId) || id,
            };
          })
          .filter((row) => row.Id);
      } catch (err) {
        if (err instanceof HttpError && /وجود ندارد/.test(err.message)) {
          continue;
        }
        throw err;
      }
    }

    return [];
  });
}

function tagPaymentRow(row: Record<string, unknown>, dealId: string, index: number): Record<string, unknown> {
  const id = IsUsableDidarId(row.Id ?? row.id ?? row.InvoiceId ?? row.PaymentId) || `pay:${dealId}:${index}`;
  return {
    ...row,
    Id: id,
    DealId: IsUsableDidarId(row.DealId) || dealId,
  };
}

export function AccountingQuoteId(value: unknown): number {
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

  if (AccountingQuoteId(response.Id ?? response.id ?? response.ID)) {
    return response;
  }

  return UnpackDidarRecord(payload);
}

export async function GetDidarAccountingQuote(quoteId: number): Promise<Record<string, unknown> | null> {
  const id = AccountingQuoteId(quoteId);
  if (!id) {
    return null;
  }

  return CacheRemember(`didar:quote:${id}`, async () => {
    const paths = ["AccountingQuote/GetQuote", "accountingQuote/GetQuote"];
    const bodies = [{ id }, { Id: id }];

    for (const path of paths) {
      for (const body of bodies) {
        try {
          const row = unpackAccountingQuote(await DidarApi(path, "POST", body));
          if (row) {
            return { ...row, Id: String(AccountingQuoteId(row.Id ?? row.id ?? row.ID) || id) };
          }
        } catch (err) {
          if (err instanceof HttpError && /وجود ندارد/.test(err.message)) {
            break;
          }
        }
      }
    }

    return null;
  });
}

const DEAL_SAVE_SKIP = new Set([
  "_id",
  "__v",
  "Items",
  "Owner",
  "Person",
  "Company",
  "Creator",
  "syncedAt",
  "createdAt",
  "updatedAt",
  "PersonName",
  "CompanyName",
  "OwnerName",
  "CanDelete",
  "CanEdit",
  "IsMine",
  "IsVisible",
  "CanViewPrice",
]);

function dealFieldsForSave(deal: Record<string, unknown>): Record<string, unknown> {
  const nested = isRecord(deal.Deal) ? { ...deal, ...deal.Deal } : cloneRow(deal);
  for (const key of DEAL_SAVE_SKIP) {
    delete nested[key];
  }
  return nested;
}

export async function UpdateDidarDeal(dealId: string, patch: Record<string, unknown> = {}, dealItems?: unknown[]): Promise<{ id: string }> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    throw new HttpError("شناسه معامله نامعتبر است.", 400);
  }

  const current = await GetDidarDeal(id);
  if (!current) {
    throw new HttpError("معامله در دیدار پیدا نشد.", 404);
  }

  const next = {
    ...dealFieldsForSave(current),
    ...patch,
    Id: id,
  };
  return SaveDidarDeal(next, dealItems);
}

export async function SaveDidarAccountingInvoice(doc: Record<string, unknown>): Promise<{ id: string }> {
  const creatorId = IsUsableDidarId(doc.CreatorId);
  if (!creatorId) {
    throw new HttpError("شناسه ثبت‌کننده فاکتور خالی است.", 400);
  }
  if (!IsUsableDidarId(doc.DealId)) {
    throw new HttpError("شناسه معامله برای صدور سند خالی است.", 400);
  }

  const payload = await DidarApi("AccountingInvoice/Create", "POST", { ...doc, CreatorId: creatorId });
  const response = isRecord(payload) ? payload.Response : payload;
  const nested = isRecord(response) ? response : {};
  const invoice = isRecord(nested.Invoice) ? nested.Invoice : nested;
  const id =
    unpackId(payload) ||
    String(AccountingQuoteId(invoice.Id ?? invoice.id ?? nested.Id ?? nested.id) || "").trim();
  if (!id) {
    throw new HttpError("دیدار شناسه فاکتور را برنگرداند.", 502);
  }
  return { id };
}

export async function ListDidarPayments(dealId: string): Promise<Record<string, unknown>[]> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return [];
  }

  return CacheRemember(`didar:payments:${id.toLowerCase()}`, async () => {
    try {
      return unpackList(await DidarApi("Payment/GetPayments", "POST", { DealId: id }))
        .list.filter(isRecord)
        .map((row, index) => tagPaymentRow(row, id, index));
    } catch {
      return [];
    }
  });
}

export async function SearchDidarDealsByContact(contactId: string): Promise<Record<string, unknown>[]> {
  const id = IsUsableDidarId(contactId);
  if (!id) {
    return [];
  }

  return CacheRemember(`didar:deals:contact:v2:${id.toLowerCase()}`, () => fetchDidarDealsByContactFromApi(id));
}

async function fetchDidarDealsByContactFromApi(contactId: string): Promise<Record<string, unknown>[]> {
  const id = IsUsableDidarId(contactId);
  if (!id) {
    return [];
  }

  const apiKey = await requireDidarApiKey();
  const bodyBase = {
    Criteria: {
      ContactIds: [id],
      Status: -1,
      SearchFromTime: "1930-01-01T00:00:00.000Z",
      SearchToTime: "9999-12-01T00:00:00.000Z",
    },
    Limit: 50,
  };
  const paths = ["deal/search_v2", "Deal/Search_v2", "deal/search", "Deal/Search"];
  const pageSize = 50;
  const maxRows = 500;

  for (const path of paths) {
    try {
      const rows: Record<string, unknown>[] = [];
      let from = 0;
      while (from < maxRows) {
        const page = unpackList(await requestDidar(apiKey, path, "POST", { ...bodyBase, From: from }));
        const batch = page.list
          .map(asDealRow)
          .filter((item): item is Record<string, unknown> => item !== null);
        rows.push(...batch);
        if (!page.list.length || page.list.length < pageSize) {
          break;
        }
        from += page.list.length;
      }
      if (rows.length) {
        return rows;
      }
    } catch {
      /* try the next known Didar search path */
    }
  }

  return [];
}

export async function SearchDidarDealsByContactLive(contactId: string): Promise<Record<string, unknown>[]> {
  return fetchDidarDealsByContactFromApi(contactId);
}

async function fetchDidarDealsByOwnerFromApi(ownerId: string): Promise<Record<string, unknown>[]> {
  const id = IsUsableDidarId(ownerId);
  if (!id) {
    return [];
  }

  const apiKey = await requireDidarApiKey();
  const paths = ["deal/search_v2", "Deal/Search_v2", "deal/search", "Deal/Search"];
  const time = {
    Status: -1,
    SearchFromTime: "1930-01-01T00:00:00.000Z",
    SearchToTime: "9999-12-01T00:00:00.000Z",
  };
  const criteriaList = [
    { OwnerId: id, ...time },
    { UserId: id, ...time },
  ];
  const pageSize = 50;
  const maxRows = 500;
  const ownerKey = id.toLowerCase();

  function rowOwnerIds(row: Record<string, unknown>): string[] {
    const fields = isRecord(row.Deal) ? { ...row, ...row.Deal } : row;
    const owner = isRecord(fields.Owner) ? fields.Owner : {};
    return [...new Set(
      [fields.OwnerId, fields.OwnerID, owner.Id, owner.UserId, fields.UserId]
        .map((value) => IsUsableDidarId(value))
        .filter(Boolean)
        .map((value) => value.toLowerCase())
    )];
  }

  function ownedByExpert(row: Record<string, unknown>): boolean {
    const owners = rowOwnerIds(row);
    return !owners.length || owners.includes(ownerKey);
  }

  for (const Criteria of criteriaList) {
    const bodyBase = { Criteria, Limit: pageSize };
    for (const path of paths) {
      try {
        const rows: Record<string, unknown>[] = [];
        let from = 0;
        while (from < maxRows) {
          const page = unpackList(await requestDidar(apiKey, path, "POST", { ...bodyBase, From: from }));
          const batch = page.list
            .map(asDealRow)
            .filter((item): item is Record<string, unknown> => item !== null && ownedByExpert(item));
          rows.push(...batch);
          if (!page.list.length || page.list.length < pageSize) {
            break;
          }
          from += page.list.length;
        }
        if (rows.length) {
          return rows;
        }
      } catch {
        /* try the next known Didar search path */
      }
    }
  }

  return [];
}

export async function SearchDidarDealsByOwnerLive(ownerId: string): Promise<Record<string, unknown>[]> {
  return fetchDidarDealsByOwnerFromApi(ownerId);
}

export async function SearchDidarDealsByContactSynced(contactId: string): Promise<Record<string, unknown>[]> {
  const id = IsUsableDidarId(contactId);
  if (!id) {
    return [];
  }

  const rows = await DidarDeal.find({
    $or: [{ PersonId: id }, { ContactId: id }, { ContactIds: id }],
  })
    .sort({ updatedAt: -1 })
    .limit(500)
    .lean();

  return rows.map((row) => row as Record<string, unknown>);
}

export async function SearchDidarDealsByOwnerSynced(ownerIds: string[]): Promise<Record<string, unknown>[]> {
  const ids = [...new Set(ownerIds.map((value) => IsUsableDidarId(value)).filter(Boolean))];
  if (!ids.length) {
    return [];
  }

  const rows = await DidarDeal.find({ OwnerId: { $in: ids } })
    .sort({ updatedAt: -1 })
    .limit(500)
    .lean();

  return rows.map((row) => row as Record<string, unknown>);
}

export async function SearchDidarDealsByOwner(ownerId: string): Promise<Record<string, unknown>[]> {
  const id = IsUsableDidarId(ownerId);
  if (!id) {
    return [];
  }

  return CacheRemember(`didar:deals:owner:v3:${id.toLowerCase()}`, () => fetchDidarDealsByOwnerFromApi(id));
}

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
  deals: { busy: false, progress: blankProgress() },
};

function setSyncProgress(kind: DidarSyncKind, patch: Partial<DidarSyncProgress>): DidarSyncProgress {
  const job = syncJobs[kind];
  job.progress = { ...job.progress, ...patch };
  return { ...job.progress };
}

export function GetDidarSyncProgress(kind: DidarSyncKind): DidarSyncProgress {
  return { ...syncJobs[kind].progress };
}

export function StartDidarSync(kind: DidarSyncKind): DidarSyncProgress {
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

  return GetDidarSyncProgress(kind);
}

async function runDidarSync(kind: DidarSyncKind): Promise<{ count: number }> {
  if (kind === "users") {
    return SyncDidarUsers();
  }
  if (kind === "companies") {
    return SyncDidarCompanies();
  }
  if (kind === "products") {
    return SyncDidarProducts();
  }
  if (kind === "deals") {
    return SyncDidarDeals();
  }
  return SyncDidarCustomers();
}

async function runPagedDidarSync(options: {
  kind: DidarSyncKind;
  noun: string;
  fetchPage: (apiKey: string) => Promise<unknown>;
  model: Model<DidarRecord>;
  preserveKeys?: readonly string[];
  defaultsOnInsert?: Record<string, unknown>;
  /** Runs in background after sync is marked complete (credentials, enrichment, etc.). */
  postSync?: (ids: string[]) => Promise<unknown>;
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

  try {
    const apiKey = await requireDidarApiKey();
    const syncedAt = new Date();

    setSyncProgress(options.kind, {
      message: "در حال دریافت از دیدار...",
    });

    const page = unpackList(await options.fetchPage(apiKey));
    const total = page.total || page.list.length;
    const pageIds = uniqueById(page.list.map(toDidarDocument)).map((doc) => doc.Id);
    const upserted = await UpsertDidarDocuments(options.model, page.list, syncedAt, {
      preserveKeys: options.preserveKeys,
      defaultsOnInsert: options.defaultsOnInsert,
    });

    setSyncProgress(options.kind, {
      upserted,
      total: Number.isFinite(total) ? total : upserted,
      message: `${upserted.toLocaleString("fa-IR")} از ${Number(total).toLocaleString("fa-IR")} ${options.noun} ذخیره شد.`,
    });

    await options.record(upserted);
    setSyncProgress(options.kind, {
      running: false,
      done: true,
      upserted,
      total: Number.isFinite(total) ? total : upserted,
      message: `${upserted.toLocaleString("fa-IR")} ${options.noun} با موفقیت سینک شد.`,
    });

    if (options.postSync) {
      void options.postSync(pageIds).catch(() => undefined);
    }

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

export async function SyncDidarProducts(): Promise<{ count: number }> {
  return runPagedDidarSync({
    kind: "products",
    noun: "محصول",
    model: DidarProduct,
    record: RecordDidarProductSync,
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

export async function SyncDidarUsers(): Promise<{ count: number }> {
  return runPagedDidarSync({
    kind: "users",
    noun: "کاربر",
    model: DidarUser,
    preserveKeys: EXPERT_LOCAL_KEYS,
    postSync: EnsureExpertCredentialsForIds,
    record: RecordDidarSync,
    fetchPage: (apiKey) =>
      requestDidar(
        apiKey,
        "User/List",
        "POST",
        { From: 0, Limit: SYNC_FETCH_LIMIT },
        SYNC_REQUEST_TIMEOUT_MS
      ),
  });
}

export async function SyncDidarCompanies(): Promise<{ count: number }> {
  return runPagedDidarSync({
    kind: "companies",
    noun: "شرکت",
    model: DidarCompany,
    record: RecordDidarCompanySync,
    fetchPage: (apiKey) =>
      requestDidar(
        apiKey,
        "contact/CompanySearch",
        "POST",
        {
          Criteria: CONTACT_SEARCH_CRITERIA,
          From: 0,
          Limit: SYNC_FETCH_LIMIT,
        },
        SYNC_REQUEST_TIMEOUT_MS
      ),
  });
}

export async function SyncDidarCustomers(): Promise<{ count: number }> {
  return runPagedDidarSync({
    kind: "customers",
    noun: "مشتری",
    model: DidarCustomer,
    preserveKeys: CUSTOMER_LOCAL_KEYS,
    defaultsOnInsert: { CanAccessToPanel: false },
    postSync: EnsureCustomerCredentialsForIds,
    record: RecordDidarCustomerSync,
    fetchPage: (apiKey) =>
      requestDidar(
        apiKey,
        "contact/PersonSearch",
        "POST",
        {
          Criteria: CONTACT_SEARCH_CRITERIA,
          From: 0,
          Limit: SYNC_FETCH_LIMIT,
        },
        SYNC_REQUEST_TIMEOUT_MS
      ),
  });
}

function didarDisplayName(record: Record<string, unknown> | null, ...keys: string[]): string {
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

function tagDidarDeal(row: unknown): Record<string, unknown> {
  const data = cloneRow(row);
  const nested = isRecord(data.Deal) ? data.Deal : null;
  const deal = nested ? { ...data, ...nested } : data;
  const id = IsUsableDidarId(deal.Id ?? deal.id);
  if (id) {
    deal.Id = id;
  }
  if (deal.FinalAdjustmentPrice == null && deal.Price != null) {
    deal.FinalAdjustmentPrice = deal.Price;
  }

  const person = isRecord(deal.Person) ? deal.Person : isRecord(data.Person) ? data.Person : null;
  const company = isRecord(deal.Company) ? deal.Company : isRecord(data.Company) ? data.Company : null;
  const owner = isRecord(deal.Owner) ? deal.Owner : isRecord(data.Owner) ? data.Owner : null;

  if (!String(deal.PersonName || "").trim()) {
    deal.PersonName =
      didarDisplayName(person, "DisplayName", "PersonName", "ContactName") ||
      `${didarDisplayName(person, "FirstName")} ${didarDisplayName(person, "LastName")}`.trim();
  }
  if (!String(deal.CompanyName || "").trim()) {
    deal.CompanyName = didarDisplayName(company, "CompanyName", "DisplayName");
  }
  if (!String(deal.OwnerName || "").trim()) {
    deal.OwnerName = didarDisplayName(owner, "DisplayName", "UserName");
  }

  return deal;
}

async function fetchDidarDealList(apiKey: string, body: Record<string, unknown>): Promise<{ list: unknown[]; total: number }> {
  const paths = cachedDealSearchPath
    ? [cachedDealSearchPath, ...DEAL_SEARCH_PATHS.filter((path) => path !== cachedDealSearchPath)]
    : [...DEAL_SEARCH_PATHS];
  let lastError: unknown;

  for (const path of paths) {
    try {
      const page = unpackList(await requestDidar(apiKey, path, "POST", body, SYNC_REQUEST_TIMEOUT_MS));
      cachedDealSearchPath = path;
      const deals = page.list.map(asDealRow).filter((item): item is Record<string, unknown> => item !== null).map(tagDidarDeal);
      return { list: deals, total: page.total || deals.length };
    } catch (err) {
      lastError = err;
      if (!(err instanceof HttpError) || !/وجود ندارد/.test(err.message)) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new HttpError("فهرست معاملات دیدار دریافت نشد.", 502);
}

async function enrichDidarDealNames(ids: string[]): Promise<void> {
  const uniqueIds = [...new Set(ids.map((id) => String(id || "").trim()).filter(Boolean))];
  if (!uniqueIds.length) {
    return;
  }

  const deals = await DidarDeal.find({ Id: { $in: uniqueIds } })
    .select("Id PersonId ContactId CompanyId OwnerId")
    .lean();
  if (!deals.length) {
    return;
  }

  const personIds = [
    ...new Set(deals.flatMap((row) => [IsUsableDidarId(row.PersonId), IsUsableDidarId(row.ContactId)].filter(Boolean))),
  ];
  const companyIds = [...new Set(deals.map((row) => IsUsableDidarId(row.CompanyId)).filter(Boolean))];
  const ownerIds = [...new Set(deals.map((row) => IsUsableDidarId(row.OwnerId)).filter(Boolean))];

  const [people, companies, users] = await Promise.all([
    personIds.length
      ? DidarCustomer.find({ Id: { $in: personIds } }).select("Id DisplayName FirstName LastName").lean()
      : [],
    companyIds.length
      ? DidarCompany.find({ Id: { $in: companyIds } }).select("Id CompanyName DisplayName").lean()
      : [],
    ownerIds.length
      ? DidarUser.find({ $or: [{ Id: { $in: ownerIds } }, { UserId: { $in: ownerIds } }] })
          .select("Id UserId DisplayName UserName")
          .lean()
      : [],
  ]);

  const personNames = new Map<string, string>();
  for (const row of people) {
    const name = String(row.DisplayName || `${String(row.FirstName || "")} ${String(row.LastName || "")}`.trim()).trim();
    if (row.Id && name) {
      personNames.set(String(row.Id).toLowerCase(), name);
    }
  }
  const companyNames = new Map<string, string>();
  for (const row of companies) {
    const name = String(row.CompanyName || row.DisplayName || "").trim();
    if (row.Id && name) {
      companyNames.set(String(row.Id).toLowerCase(), name);
    }
  }
  const ownerNames = new Map<string, string>();
  for (const row of users) {
    const name = String(row.DisplayName || row.UserName || "").trim();
    if (!name) {
      continue;
    }
    if (row.Id) {
      ownerNames.set(String(row.Id).toLowerCase(), name);
    }
    if (row.UserId) {
      ownerNames.set(String(row.UserId).toLowerCase(), name);
    }
  }

  await DidarDeal.bulkWrite(
    deals.map((deal) => ({
      updateOne: {
        filter: { Id: deal.Id },
        update: {
          $set: {
            PersonName: personNames.get(IsUsableDidarId(deal.PersonId || deal.ContactId).toLowerCase()) || "",
            CompanyName: companyNames.get(IsUsableDidarId(deal.CompanyId).toLowerCase()) || "",
            OwnerName: ownerNames.get(IsUsableDidarId(deal.OwnerId).toLowerCase()) || "",
          },
        },
      },
    })),
    { ordered: false }
  );
}

export async function SyncDidarDeals(): Promise<{ count: number }> {
  const time = {
    Status: -1,
    SearchFromTime: "1930-01-01T00:00:00.000Z",
    SearchToTime: "9999-12-01T00:00:00.000Z",
  };

  return runPagedDidarSync({
    kind: "deals",
    noun: "معامله",
    model: DidarDeal,
    postSync: async (ids) => {
      const syncedDealIds = new Set(
        ids.map((id) => IsUsableDidarId(id).toLowerCase()).filter(Boolean)
      );
      await enrichDidarDealNames(ids);
      await SyncPurchaseRequestsAfterDealSync(syncedDealIds);
    },
    record: RecordDidarDealSync,
    fetchPage: async (apiKey) => {
      const page = await fetchDidarDealList(apiKey, { Criteria: time, From: 0, Limit: SYNC_FETCH_LIMIT });
      return {
        Response: {
          List: page.list,
          TotalCount: page.total,
        },
      };
    },
  });
}

export function GetCustomerSyncProgress(): DidarSyncProgress {
  return GetDidarSyncProgress("customers");
}

export function StartCustomerSync(): DidarSyncProgress {
  return StartDidarSync("customers");
}
