import mongoose from "mongoose";
import { DidarCustomer } from "../models/didar-customer";
import { DidarProduct } from "../models/didar-product";
import { PurchaseRequest } from "../models/purchase-request";
import { DidarUser, type DidarRecord } from "../models/didar-user";
import {
  saveDidarDeal,
  pickDefaultDealPipeline,
  resolveDidarOwnerId,
  DIDAR_EMPTY_GUID,
  isUsableDidarId,
  getDidarDeal,
  getDidarDealLive,
  searchDidarDealsByContact,
  searchDidarDealsByContactLive,
  normalizeDidarDealStatus,
  didarStageTitle,
  didarPipelineTitle,
} from "./didar";
import { HttpError } from "./http-error";
import { isDidarTrue, ownerIdFromRecord, presentDidarDeal, toDidarView, didarUserPicPath } from "./didar-view";
import { hydrateDidarRecord } from "./didar-resolve";
import { listDidarDealDocuments, type DidarInvoiceView } from "./didar-invoice";
import { resolvedCustomerAccount } from "./customer-access";
import { notifyExpertPurchaseRequest } from "./bale";
import { addDidarDealNoteWithFiles, saveDidarDealNote } from "./didar-activity";
import { didarSearchFilter } from "./didar-grid-query";
import { toEnglishDigits } from "./password";
import { savePurchaseFiles, formatPurchaseAttachmentsForDidar, purchaseAttachmentSummaryUrls, readPurchaseFile, type PurchaseAttachment } from "./purchase-files";
import { invalidateDidarCustomerCache, isSameCacheDay } from "./cache";
import config from "../config";

export type CatalogProduct = {
  id: string;
  title: string;
  code: string;
  unit: string;
  unitPrice: number;
  stock: string;
};

export type PurchaseItemInput = {
  id: string;
  quantity: number;
};

function asRecord(doc: unknown): Record<string, unknown> {
  return doc && typeof doc === "object" && !Array.isArray(doc) ? (doc as Record<string, unknown>) : {};
}

function numberField(record: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = Number(record[key]);
    if (Number.isFinite(value)) {
      return value;
    }
  }
  return 0;
}

function textField(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (value != null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
}

export function faNumber(value: unknown): string {
  return Number(value || 0).toLocaleString("fa-IR");
}

export function dealStatusLabel(status: unknown, stageTitle = ""): string {
  const value = String(status || "Pending").trim();
  if (/won|success|closedwon/i.test(value)) {
    return "تایید شده";
  }
  if (/lost|reject|closedlost/i.test(value)) {
    return "رد شده";
  }
  const stage = String(stageTitle || "").trim();
  if (stage) {
    return stage;
  }
  if (/open|progress|inprogress/i.test(value)) {
    return "در حال بررسی";
  }
  return "در انتظار بررسی";
}

export function dealStatusClass(status: unknown): string {
  const value = String(status || "Pending").trim();
  if (/won|success|closedwon/i.test(value)) {
    return "bg-emerald-50 text-emerald-700";
  }
  if (/lost|reject|closedlost/i.test(value)) {
    return "bg-red-50 text-red-700";
  }
  return "bg-brand-soft text-brand";
}

export async function loadPanelCustomer(sessionId: string): Promise<DidarRecord | null> {
  if (!sessionId) {
    return null;
  }

  const customer = await DidarCustomer.findById(sessionId).lean();
  if (!customer || !isDidarTrue((customer as Record<string, unknown>).CanAccessToPanel)) {
    return null;
  }

  return customer as DidarRecord;
}

export function catalogFromProduct(doc: unknown): CatalogProduct | null {
  const view = toDidarView(doc);
  const id = String(view.Id || "").trim();
  const title = textField(view, "Title", "ItemTitle", "DisplayName", "Code", "ItemCode");
  if (!id || !title) {
    return null;
  }

  const stockValue = view.Quantity;
  const stock =
    stockValue == null || stockValue === ""
      ? ""
      : Number.isFinite(Number(stockValue))
        ? faNumber(stockValue)
        : String(stockValue);

  return {
    id,
    title,
    code: textField(view, "Code", "ItemCode"),
    unit: textField(view, "Unit"),
    unitPrice: numberField(view, "UnitPrice", "Fee1", "FinalPrice"),
    stock,
  };
}

export const CATALOG_PAGE_SIZE = 40;
export const DIDAR_PRODUCT_FILTER = { source: "didar" };
export const DIDAR_CATALOG_FILTER = { source: "didar", IsActive: { $ne: false } };

export type CatalogPage = {
  products: CatalogProduct[];
  page: number;
  total: number;
  done: boolean;
};

export async function listCatalog(q = "", page = 1, limit = CATALOG_PAGE_SIZE): Promise<CatalogPage> {
  const term = toEnglishDigits(q).trim();
  const filter = {
    ...DIDAR_CATALOG_FILTER,
    ...didarSearchFilter(term, ["Title", "Code", "ItemTitle", "ItemCode", "Description", "Unit", "CategoryTitle", "Id"]),
  };
  const size = Math.min(80, Math.max(1, Math.floor(limit) || CATALOG_PAGE_SIZE));
  const current = Math.max(1, Math.floor(page) || 1);
  const skip = (current - 1) * size;
  const [rows, total] = await Promise.all([
    DidarProduct.find(filter).sort({ Title: 1, Code: 1 }).skip(skip).limit(size).lean(),
    DidarProduct.countDocuments(filter),
  ]);
  const products = rows.map(catalogFromProduct).filter((item): item is CatalogProduct => Boolean(item));

  return {
    products,
    page: current,
    total,
    done: skip + rows.length >= total,
  };
}

export function parsePurchaseItems(raw: unknown): PurchaseItemInput[] {
  let parsed: unknown = raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new HttpError("فهرست محصولات نامعتبر است.", 400);
    }
  }

  if (!Array.isArray(parsed)) {
    throw new HttpError("حداقل یک محصول انتخاب کنید.", 400);
  }

  const items: PurchaseItemInput[] = [];
  const seen = new Set<string>();

  for (const row of parsed) {
    const record = asRecord(row);
    const id = String(record.id || record.productId || "").trim();
    const quantity = Math.floor(Number(toEnglishDigits(record.quantity)) || 0);
    if (!id || quantity < 1) {
      continue;
    }
    if (seen.has(id)) {
      const current = items.find((item) => item.id === id);
      if (current) {
        current.quantity = Math.min(9999, current.quantity + quantity);
      }
      continue;
    }
    seen.add(id);
    items.push({ id, quantity: Math.min(9999, quantity) });
    if (items.length >= 40) {
      break;
    }
  }

  return items;
}

function companyIdFrom(record: Record<string, unknown>): string {
  const value = record.CompanyId ?? record.companyId;
  return value == null ? "" : String(value).trim();
}

async function attachPurchaseImagesAsDidarNote(input: {
  requestId: string;
  dealId: string;
  ownerId: string;
  contactId: string;
  trimmedNote: string;
  attachments: PurchaseAttachment[];
}): Promise<void> {
  const images = input.attachments.filter((file) => String(file.mime || "").toLowerCase().startsWith("image/"));
  if (!images.length) {
    return;
  }

  const files = await Promise.all(
    images.map(async (file) => ({
      buffer: await readPurchaseFile(input.requestId, file.storedName),
      filename: file.originalName,
      mime: file.mime,
    }))
  );

  const lines = images.map((file) => `- ${file.originalName}`);
  const resultNote = [
    "تصاویر پیوست‌شده مشتری از پنل باشگاه:",
    ...lines,
    input.trimmedNote ? `\nیادداشت مشتری:\n${input.trimmedNote}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  await addDidarDealNoteWithFiles(
    {
      dealId: input.dealId,
      ownerId: input.ownerId,
      contactId: input.contactId,
      title: "پیوست درخواست خرید",
      resultNote,
    },
    files
  );
}

export async function createPurchaseRequest(
  customer: DidarRecord,
  rawItems: unknown,
  note: string,
  uploaded: Array<{ buffer: Buffer; mimetype: string; size: number; originalname: string }> = [],
  baseUrl = ""
) {
  const contactId = String(customer.Id || "").trim();
  if (!contactId) {
    throw new HttpError("شناسه مشتری در دیدار پیدا نشد.", 400);
  }

  const trimmedNote = String(note || "").trim().slice(0, 500);
  const wanted = parsePurchaseItems(rawItems);
  if (!wanted.length && !trimmedNote && !uploaded.length) {
    throw new HttpError("حداقل یک محصول، توضیح یا پیوست وارد کنید.", 400);
  }

  const products = await DidarProduct.find({
    Id: { $in: wanted.map((item) => item.id) },
    ...DIDAR_PRODUCT_FILTER,
  }).lean();
  const byId = new Map(products.map((item) => [String((item as DidarRecord).Id), catalogFromProduct(item)]));

  const items = wanted.map((item) => {
    const product = byId.get(item.id);
    if (!product) {
      throw new HttpError("یکی از محصولات انتخاب‌شده پیدا نشد.", 400);
    }
    return {
      productId: product.id,
      title: product.title,
      code: product.code,
      unit: product.unit,
      unitPrice: product.unitPrice,
      quantity: item.quantity,
    };
  });

  const account = resolvedCustomerAccount(customer);
  const title = `معامله — ${account.displayName}`;
  const lines = items.map((item) => {
    const price = item.unitPrice ? ` — ${faNumber(item.unitPrice)}` : "";
    const code = item.code ? ` (${item.code})` : "";
    const unit = item.unit ? ` ${item.unit}` : "";
    return `- ${item.title}${code} × ${item.quantity}${unit}${price}`;
  });
  const view = toDidarView(customer);
  const [pipeline, ownerId] = await Promise.all([
    pickDefaultDealPipeline(),
    resolveDidarOwnerId(ownerIdFromRecord(view)),
  ]);

  const companyIdRaw = companyIdFrom(view);
  const companyId = companyIdRaw && companyIdRaw !== DIDAR_EMPTY_GUID ? companyIdRaw : DIDAR_EMPTY_GUID;
  const price = items.reduce((sum, item) => sum + (Number(item.unitPrice) || 0) * item.quantity, 0);

  const pipelineId = pipeline.pipelineId;
  const stageId = pipeline.stageId;

  const request = await PurchaseRequest.create({
    customerMongoId: String(customer._id || ""),
    customerDidarId: contactId,
    didarDealId: "",
    title,
    note: trimmedNote,
    status: "Pending",
    pipelineStageTitle: pipeline.stageTitle,
    statusSyncedAt: new Date(),
    items,
    attachments: [] as PurchaseAttachment[],
  });

  const requestId = String(request._id || "");
  let attachments: PurchaseAttachment[] = [];
  if (uploaded.length) {
    attachments = await savePurchaseFiles(requestId, uploaded);
    await PurchaseRequest.updateOne({ _id: request._id }, { $set: { attachments } });
  }

  const imageCount = attachments.filter((file) => String(file.mime || "").toLowerCase().startsWith("image/")).length;
  const nonImageAttachments = attachments.filter((file) => !String(file.mime || "").toLowerCase().startsWith("image/"));
  const attachmentText = formatPurchaseAttachmentsForDidar(nonImageAttachments, baseUrl, requestId);
  const description = [
    "درخواست خرید از پنل باشگاه مشتریان دامون",
    "",
    "محصولات:",
    ...(lines.length ? lines : ["- از فهرست محصولات چیزی انتخاب نشده است."]),
    trimmedNote ? `\nیادداشت مشتری:\n${trimmedNote}` : "",
    imageCount ? `\nتصاویر (${imageCount.toLocaleString("fa-IR")} مورد) در یادداشت معامله پیوست می‌شوند.` : "",
    attachmentText,
  ]
    .filter(Boolean)
    .join("\n");

  const deal: Record<string, unknown> = {
    OwnerId: ownerId,
    PersonId: contactId,
    ContactId: contactId,
    CompanyId: companyId,
    SourceId: DIDAR_EMPTY_GUID,
    PipelineId: pipelineId,
    PipelineStageId: stageId,
    LostReasonId: DIDAR_EMPTY_GUID,
    CreatorId: ownerId,
    Title: title,
    Description: description,
    Price: String(price || 0),
    VisibilityType: "Owner",
    Status: "Pending",
  };

  const fieldKey = config.didarDealAttachmentsField;
  const fieldValue = purchaseAttachmentSummaryUrls(attachments, baseUrl, requestId);
  if (fieldKey && fieldValue) {
    deal.Fields = { [fieldKey]: fieldValue };
  }

  const saved = await saveDidarDeal(
    deal,
    items
      .filter((item) => isUsableDidarId(item.productId))
      .map((item) => ({
        ProductId: item.productId,
        ProductCode: item.code || "",
        Description: item.title,
        Quantity: item.quantity,
        UnitPrice: item.unitPrice || 0,
        Discount: 0,
        Unit: item.unit || "",
      }))
  );
  await invalidateDidarCustomerCache(contactId, saved.id);
  await PurchaseRequest.updateOne({ _id: request._id }, { $set: { didarDealId: saved.id } });

  await attachPurchaseImagesAsDidarNote({
    requestId,
    dealId: saved.id,
    ownerId,
    contactId,
    trimmedNote,
    attachments,
  }).catch(() => undefined);

  const claim = await PurchaseRequest.updateOne(
    { _id: request._id, baleNotifiedAt: null },
    { $set: { baleNotifiedAt: new Date() } }
  );
  if (claim.modifiedCount) {
    const notified = await notifyExpertPurchaseRequest({
      ownerId,
      customerName: account.displayName,
      title,
      items: items.map((item) => ({ title: item.title, quantity: item.quantity, code: item.code })),
      note: trimmedNote,
      dealId: saved.id,
      requestId,
      attachments,
    }).catch(() => false);
    if (!notified) {
      await PurchaseRequest.updateOne({ _id: request._id }, { $set: { baleNotifiedAt: null } });
    }
  }

  return {
    ...(request.toObject ? request.toObject() : request),
    didarDealId: saved.id,
    attachments,
  };
}

function dealFields(deal: Record<string, unknown>): Record<string, unknown> {
  const nested = deal.Deal;
  return nested && typeof nested === "object" && !Array.isArray(nested)
    ? (nested as Record<string, unknown>)
    : deal;
}

async function applyDidarDealStatus(
  requestId: unknown,
  deal: Record<string, unknown>,
  previous?: { status?: string; pipelineStageTitle?: string; statusSyncedAt?: unknown }
): Promise<{ status: string; pipelineStageTitle: string }> {
  const fields = dealFields(deal);
  const status =
    normalizeDidarDealStatus(fields.Status ?? fields.DealStatus ?? fields.status) ||
    String(previous?.status || "Pending");
  const pipelineStageTitle =
    String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim() ||
    (await didarStageTitle(String(fields.PipelineStageId ?? fields.pipelineStageId ?? ""))) ||
    String(previous?.pipelineStageTitle || "");
  if (
    previous &&
    previous.status === status &&
    String(previous.pipelineStageTitle || "") === pipelineStageTitle &&
    isSameCacheDay(previous.statusSyncedAt)
  ) {
    return { status, pipelineStageTitle };
  }
  await PurchaseRequest.updateOne(
    { _id: requestId },
    { $set: { status, pipelineStageTitle, statusSyncedAt: new Date() } }
  );
  return { status, pipelineStageTitle };
}

export async function refreshPurchaseStatuses(customerMongoId: string, customerDidarId: string): Promise<void> {
  const rows = await PurchaseRequest.find({
    customerMongoId,
    didarDealId: { $nin: ["", null] },
  })
    .select("didarDealId status pipelineStageTitle statusSyncedAt")
    .lean();
  if (!rows.length) {
    return;
  }

  const stale = rows.filter((row) => !isSameCacheDay(row.statusSyncedAt));
  if (!stale.length) {
    return;
  }

  let deals: Record<string, unknown>[] = [];
  try {
    deals = await searchDidarDealsByContact(customerDidarId);
  } catch {
    deals = [];
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const deal of deals) {
    const fields = dealFields(deal);
    const id = isUsableDidarId(fields.Id ?? fields.id ?? deal.Id ?? deal.id).toLowerCase();
    if (id) {
      byId.set(id, fields);
    }
  }

  const missing = stale.filter((row) => !byId.has(String(row.didarDealId || "").toLowerCase()));
  const skipped = new Set(missing.slice(20).map((row) => String(row._id)));
  await Promise.all(
    missing.slice(0, 20).map(async (row) => {
      try {
        const deal = await getDidarDeal(String(row.didarDealId || ""));
        const fields = deal ? dealFields(deal) : null;
        const id = isUsableDidarId(fields?.Id ?? fields?.id ?? row.didarDealId).toLowerCase();
        if (fields && id) {
          byId.set(id, fields);
        }
      } catch {
        /* keep local status and retry on the next stale window */
      }
    })
  );

  await Promise.all(
    stale.map(async (row) => {
      if (skipped.has(String(row._id))) {
        return;
      }
      const deal = byId.get(String(row.didarDealId || "").toLowerCase());
      if (!deal) {
        await PurchaseRequest.updateOne({ _id: row._id }, { $set: { statusSyncedAt: new Date() } });
        return;
      }
      await applyDidarDealStatus(row._id, deal, row);
    })
  );
}

export function customerDealTitle(code: unknown): string {
  const text = String(code ?? "").trim();
  return text ? `معامله ${text}` : "معامله";
}

function dealBelongsToContact(fields: Record<string, unknown>, contactId: string): boolean {
  const key = contactId.toLowerCase();
  const personId = isUsableDidarId(fields.PersonId ?? fields.ContactId);
  const contactIds = Array.isArray(fields.ContactIds)
    ? fields.ContactIds.map((value) => isUsableDidarId(value)).filter(Boolean)
    : [];
  if (personId.toLowerCase() === key) {
    return true;
  }
  return contactIds.some((id) => id.toLowerCase() === key);
}

function dealRowTime(fields: Record<string, unknown>, fallback?: Date | string | null): number {
  for (const key of ["LastUpdateTime", "LastUpdate", "RegisterTime", "RegisterDate"]) {
    const value = fields[key];
    if (value) {
      const parsed = Date.parse(String(value));
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }
  }
  if (fallback) {
    const parsed = Date.parse(String(fallback));
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  return 0;
}

type PurchaseHistoryRow = Record<string, unknown> & {
  _id: unknown;
  didarDealId?: string;
  title: string;
  displayCode?: string;
  detailPath: string;
  createdAt?: Date | string;
  status?: string;
  pipelineStageTitle?: string;
  items?: unknown[];
  note?: string;
  attachments?: unknown[];
};

export async function listPurchaseRequests(customerMongoId: string, customerDidarId = "") {
  const contactId = isUsableDidarId(customerDidarId);
  const localRows = await PurchaseRequest.find({ customerMongoId }).sort({ createdAt: -1 }).limit(100).lean();

  if (!contactId) {
    return localRows.map((row) => ({
      ...row,
      title: customerDealTitle(""),
      displayCode: "",
      detailPath: `/purchase-requests/${String(row._id || "")}`,
    })) as PurchaseHistoryRow[];
  }

  let liveDeals: Record<string, unknown>[] = [];
  try {
    liveDeals = await searchDidarDealsByContactLive(contactId);
  } catch {
    liveDeals = [];
  }

  const dealById = new Map<string, Record<string, unknown>>();
  for (const deal of liveDeals) {
    const fields = dealFields(deal);
    const id = isUsableDidarId(fields.Id ?? fields.id ?? deal.Id ?? deal.id);
    if (id && dealBelongsToContact(fields, contactId)) {
      dealById.set(id.toLowerCase(), { ...fields, Id: id });
    }
  }

  const localByDealId = new Map<string, (typeof localRows)[number]>();
  const pendingLocal: typeof localRows = [];
  for (const row of localRows) {
    const dealId = isUsableDidarId(row.didarDealId);
    if (dealId) {
      localByDealId.set(dealId.toLowerCase(), row);
      if (!dealById.has(dealId.toLowerCase())) {
        try {
          const deal = await getDidarDealLive(dealId);
          if (deal) {
            const fields = dealFields(deal);
            if (dealBelongsToContact(fields, contactId)) {
              dealById.set(dealId.toLowerCase(), { ...fields, Id: dealId });
            }
          }
        } catch {
          /* deal removed from Didar — omit from history */
        }
      }
    } else {
      pendingLocal.push(row);
    }
  }

  const rows: PurchaseHistoryRow[] = [];

  for (const [key, fields] of dealById) {
    const dealId = isUsableDidarId(fields.Id ?? key);
    if (!dealId) {
      continue;
    }
    const local = localByDealId.get(dealId.toLowerCase());
    const code = String(fields.Code ?? "").trim();
    let status = normalizeDidarDealStatus(fields.Status ?? fields.DealStatus ?? fields.status) || String(local?.status || "Pending");
    let pipelineStageTitle =
      String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim() || String(local?.pipelineStageTitle || "");

    if (local) {
      try {
        const next = await applyDidarDealStatus(local._id, fields, local);
        status = next.status;
        pipelineStageTitle = next.pipelineStageTitle;
      } catch {
        /* keep live values from Didar */
      }
    }

    rows.push({
      ...(local || {}),
      _id: local?._id || dealId,
      didarDealId: dealId,
      title: customerDealTitle(code),
      displayCode: code,
      createdAt: (local?.createdAt as Date | undefined) || String(fields.RegisterTime ?? fields.LastUpdateTime ?? "") || new Date(),
      status,
      pipelineStageTitle,
      items: local?.items || [],
      note: local?.note || "",
      attachments: local?.attachments || [],
      detailPath: local?._id ? `/purchase-requests/${String(local._id)}` : `/purchase-requests/deals/${dealId}`,
    });
  }

  for (const local of pendingLocal) {
    rows.push({
      ...local,
      title: customerDealTitle(""),
      displayCode: "",
      detailPath: `/purchase-requests/${String(local._id || "")}`,
    });
  }

  rows.sort((a, b) => {
    const idA = isUsableDidarId(a.didarDealId);
    const idB = isUsableDidarId(b.didarDealId);
    const dealA = idA ? dealById.get(idA.toLowerCase()) : undefined;
    const dealB = idB ? dealById.get(idB.toLowerCase()) : undefined;
    const ta = dealA ? dealRowTime(dealA, a.createdAt as string | Date | undefined) : dealRowTime({}, a.createdAt as string | Date | undefined);
    const tb = dealB ? dealRowTime(dealB, b.createdAt as string | Date | undefined) : dealRowTime({}, b.createdAt as string | Date | undefined);
    return tb - ta;
  });

  return rows;
}

export type PurchaseHistoryItem = {
  id: string;
  title: string;
  displayCode: string;
  detailPath: string;
  createdAt: string;
  status: string;
  pipelineStageTitle: string;
  statusLabel: string;
  statusClass: string;
  items: Array<{ title: string; quantity: number; unit: string }>;
  note: string;
  attachmentCount: number;
  didarDealId: string;
  customerRating: number | null;
};

export function formatPurchaseHistoryForApi(rows: PurchaseHistoryRow[]): PurchaseHistoryItem[] {
  return rows.map((row) => ({
    id: String(row._id || ""),
    title: String(row.title || "معامله"),
    displayCode: String(row.displayCode || ""),
    detailPath: String(row.detailPath || `/purchase-requests/${String(row._id || "")}`),
    createdAt: row.createdAt ? new Date(row.createdAt as string | Date).toISOString() : "",
    status: String(row.status || "Pending"),
    pipelineStageTitle: String(row.pipelineStageTitle || ""),
    statusLabel: dealStatusLabel(row.status, row.pipelineStageTitle),
    statusClass: dealStatusClass(row.status),
    items: Array.isArray(row.items)
      ? row.items.map((line) => {
          const item = asRecord(line);
          return {
            title: textField(item, "title", "Title", "Description"),
            quantity: numberField(item, "quantity", "Quantity") || 1,
            unit: textField(item, "unit", "Unit"),
          };
        })
      : [],
    note: String(row.note || ""),
    attachmentCount: Array.isArray(row.attachments) ? row.attachments.length : 0,
    didarDealId: String(row.didarDealId || ""),
    customerRating: Number(row.customerRating) > 0 ? Math.min(5, Math.floor(Number(row.customerRating))) : null,
  }));
}

export const PURCHASE_HISTORY_PAGE_SIZE = 5;

export type PurchaseHistoryPage = {
  requests: PurchaseHistoryItem[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
};

export async function listPurchaseHistoryPageForCustomer(
  customerMongoId: string,
  customerDidarId = "",
  page = 1
): Promise<PurchaseHistoryPage> {
  const rows = await listPurchaseRequests(customerMongoId, customerDidarId);
  const limit = PURCHASE_HISTORY_PAGE_SIZE;
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / limit) || 1);
  const safePage = Math.min(Math.max(1, Math.floor(Number(page) || 1)), pageCount);
  const start = (safePage - 1) * limit;

  return {
    requests: formatPurchaseHistoryForApi(rows.slice(start, start + limit)),
    total,
    page: safePage,
    limit,
    pageCount,
  };
}

export async function listPurchaseHistoryForCustomer(customerMongoId: string, customerDidarId = "") {
  const result = await listPurchaseHistoryPageForCustomer(customerMongoId, customerDidarId, 1);
  return result.requests;
}

export type PurchaseRequestLive = {
  code: string;
  price: number;
  lastUpdate: string;
  error: boolean;
};

async function hydratePurchaseFromDidarDeal(
  row: Record<string, unknown>,
  deal: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const fields = dealFields(deal);
  const dealId = isUsableDidarId(fields.Id ?? row.didarDealId);
  const live: PurchaseRequestLive = { code: "", price: 0, lastUpdate: "", error: false };
  const [next, pipelineTitle, invoices] = await Promise.all([
    row._id && mongoose.isValidObjectId(String(row._id))
      ? applyDidarDealStatus(row._id, fields, row)
      : Promise.resolve({
          status: normalizeDidarDealStatus(fields.Status ?? fields.DealStatus ?? fields.status) || String(row.status || "Pending"),
          pipelineStageTitle:
            String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim() || String(row.pipelineStageTitle || ""),
        }),
    didarPipelineTitle(String(fields.PipelineId ?? "")),
    dealId ? listDidarDealDocuments(dealId, fields) : Promise.resolve([] as DidarInvoiceView[]),
  ]);
  live.code = String(fields.Code ?? "").trim();
  live.price = Number(fields.FinalAdjustmentPrice ?? fields.Price) || 0;
  live.lastUpdate = String(fields.LastUpdateTime ?? fields.LastUpdate ?? "");
  const hydrated = await hydrateDidarRecord(fields);
  const ownerId = ownerIdFromRecord(hydrated);
  if (ownerId) {
    const ownerDoc = await DidarUser.findOne({ $or: [{ Id: ownerId }, { UserId: ownerId }] }).lean();
    if (ownerDoc) {
      const current =
        hydrated.Owner && typeof hydrated.Owner === "object" && !Array.isArray(hydrated.Owner)
          ? (hydrated.Owner as Record<string, unknown>)
          : {};
      hydrated.Owner = { ...current, ...toDidarView(ownerDoc) };
    }
  }
  return {
    ...row,
    title: customerDealTitle(live.code),
    displayCode: live.code,
    status: next.status,
    pipelineStageTitle: next.pipelineStageTitle,
    live,
    invoices,
    didar: presentDidarDeal(hydrated, {
      stageTitle: next.pipelineStageTitle,
      pipelineTitle,
    }),
  };
}

export async function getPurchaseRequest(id: string, customerMongoId: string) {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  const row = await PurchaseRequest.findOne({ _id: id, customerMongoId }).lean();
  if (!row) {
    return null;
  }

  const live: PurchaseRequestLive = { code: "", price: 0, lastUpdate: "", error: false };
  const dealId = String(row.didarDealId || "").trim();
  if (!dealId) {
    return { ...row, title: customerDealTitle(""), live, invoices: [] as DidarInvoiceView[] };
  }

  try {
    const deal = await getDidarDealLive(dealId);
    if (!deal) {
      return null;
    }
    return hydratePurchaseFromDidarDeal(row as Record<string, unknown>, deal);
  } catch {
    live.error = true;
    return { ...row, title: customerDealTitle(""), live, invoices: [] as DidarInvoiceView[] };
  }
}

export async function getPurchaseRequestByDealId(dealId: string, customerMongoId: string, customerDidarId: string) {
  const id = isUsableDidarId(dealId);
  const contactId = isUsableDidarId(customerDidarId);
  if (!id || !contactId) {
    return null;
  }

  const local = await PurchaseRequest.findOne({ customerMongoId, didarDealId: new RegExp(`^${id}$`, "i") }).lean();
  if (local) {
    return getPurchaseRequest(String(local._id || ""), customerMongoId);
  }

  try {
    const deal = await getDidarDealLive(id);
    if (!deal) {
      return null;
    }
    const fields = dealFields(deal);
    if (!dealBelongsToContact(fields, contactId)) {
      return null;
    }
    return hydratePurchaseFromDidarDeal(
      {
        _id: id,
        didarDealId: id,
        customerMongoId,
        customerDidarId: contactId,
        items: [],
        note: "",
        attachments: [],
        status: "Pending",
        pipelineStageTitle: "",
      },
      deal
    );
  } catch {
    return null;
  }
}

export async function getDealOwnerPicturePath(requestId: string, customerMongoId: string): Promise<string> {
  if (!mongoose.isValidObjectId(requestId)) {
    return "";
  }
  const row = await PurchaseRequest.findOne({ _id: requestId, customerMongoId }).select("didarDealId").lean();
  const dealId = String((row as { didarDealId?: unknown } | null)?.didarDealId || "").trim();
  if (!dealId) {
    return "";
  }
  const deal = await getDidarDeal(dealId).catch(() => null);
  if (!deal) {
    return "";
  }
  const fields = dealFields(deal);
  const ownerId = ownerIdFromRecord(fields);
  if (!ownerId) {
    return "";
  }
  const ownerDoc = await DidarUser.findOne({ $or: [{ Id: ownerId }, { UserId: ownerId }] }).lean();
  if (!ownerDoc) {
    return "";
  }
  const view = toDidarView(ownerDoc);
  if (!isDidarTrue(view.HasPicture)) {
    return "";
  }
  return didarUserPicPath(view.PictureUrl);
}

function contactIdFromDealFields(fields: Record<string, unknown>, fallback: string): string {
  const direct = isUsableDidarId(fields.PersonId ?? fields.ContactId);
  if (direct) {
    return direct;
  }
  const contactIds = Array.isArray(fields.ContactIds) ? fields.ContactIds : [];
  for (const entry of contactIds) {
    const id = isUsableDidarId(entry);
    if (id) {
      return id;
    }
  }
  return isUsableDidarId(fallback) || fallback;
}

function formatCustomerRatingStars(rating: number): string {
  const value = Math.min(5, Math.max(1, Math.floor(Number(rating) || 0)));
  return `${"★".repeat(value)}${"☆".repeat(5 - value)}`;
}

export async function submitCustomerPurchaseReview(
  customerMongoId: string,
  customerDidarId: string,
  customerName: string,
  target: { requestId?: string; dealId?: string },
  rating: number,
  reviewText: string
): Promise<{ rating: number; review: string; reviewedAt: string }> {
  const ratingValue = Math.min(5, Math.max(1, Math.floor(Number(rating) || 0)));
  if (!ratingValue) {
    throw new HttpError("امتیاز بین ۱ تا ۵ انتخاب کنید.", 400);
  }

  const review = String(reviewText || "").trim().slice(0, 500);
  const requestId = String(target.requestId || "").trim();
  const dealIdParam = isUsableDidarId(target.dealId);

  let row = requestId && mongoose.isValidObjectId(requestId)
    ? await PurchaseRequest.findOne({ _id: requestId, customerMongoId }).lean()
    : null;

  if (!row && dealIdParam) {
    row = await PurchaseRequest.findOne({ customerMongoId, didarDealId: new RegExp(`^${dealIdParam}$`, "i") }).lean();
  }

  let dealId = dealIdParam || isUsableDidarId(row?.didarDealId);
  if (!dealId) {
    throw new HttpError("این سفارش به معامله دیدار متصل نیست.", 400);
  }

  if (Number(row?.customerRating) > 0) {
    throw new HttpError("قبلاً برای این سفارش امتیاز ثبت شده است.", 400);
  }

  if (!row) {
    const existing = await PurchaseRequest.findOne({
      customerMongoId,
      didarDealId: new RegExp(`^${dealId}$`, "i"),
      customerRating: { $gte: 1 },
    })
      .select("_id customerRating")
      .lean();
    if (existing?.customerRating) {
      throw new HttpError("قبلاً برای این سفارش امتیاز ثبت شده است.", 400);
    }
  }

  const contactId = isUsableDidarId(customerDidarId);
  if (!contactId) {
    throw new HttpError("حساب مشتری در دیدار مشخص نیست.", 400);
  }

  const deal = await getDidarDealLive(dealId);
  if (!deal) {
    throw new HttpError("معامله در دیدار پیدا نشد.", 404);
  }

  const fields = dealFields(deal);
  if (!dealBelongsToContact(fields, contactId)) {
    throw new HttpError("دسترسی به این معامله مجاز نیست.", 403);
  }

  const hydrated = await hydrateDidarRecord(fields);
  const ownerId = await resolveDidarOwnerId(ownerIdFromRecord(hydrated));
  const noteContactId = contactIdFromDealFields(fields, contactId);
  const displayName = String(customerName || "").trim() || "مشتری باشگاه دامون";
  const stars = formatCustomerRatingStars(ratingValue);
  const resultNote = [
    `امتیاز مشتری: ${ratingValue.toLocaleString("fa-IR")} از ۵`,
    stars,
    `مشتری: ${displayName}`,
    review ? `\nنظر مشتری:\n${review}` : "",
    "\nثبت‌شده از پنل باشگاه مشتریان دامون",
  ]
    .filter(Boolean)
    .join("\n");

  const note = await saveDidarDealNote({
    dealId,
    ownerId,
    contactId: noteContactId,
    title: `امتیاز مشتری (${ratingValue.toLocaleString("fa-IR")}/۵)`,
    resultNote,
  });

  const reviewedAt = new Date();
  const update = {
    customerRating: ratingValue,
    customerReview: review,
    customerReviewAt: reviewedAt,
    didarReviewActivityId: note.id,
  };

  if (row && mongoose.isValidObjectId(String(row._id))) {
    await PurchaseRequest.updateOne({ _id: row._id, customerMongoId }, { $set: update });
  } else {
    const code = String(fields.Code ?? "").trim();
    await PurchaseRequest.findOneAndUpdate(
      { customerMongoId, didarDealId: dealId },
      {
        $set: update,
        $setOnInsert: {
          customerDidarId: contactId,
          title: customerDealTitle(code),
          note: "",
          status: normalizeDidarDealStatus(fields.Status ?? fields.DealStatus ?? fields.status) || "Pending",
          pipelineStageTitle: String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim(),
          items: [],
          attachments: [],
        },
      },
      { upsert: true }
    );
  }

  return { rating: ratingValue, review, reviewedAt: reviewedAt.toISOString() };
}
