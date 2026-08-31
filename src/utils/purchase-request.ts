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
  searchDidarDealsByContact,
  normalizeDidarDealStatus,
  didarStageTitle,
  didarPipelineTitle,
} from "./didar";
import { HttpError } from "./http-error";
import { isDidarTrue, ownerIdFromRecord, presentDidarDeal, toDidarView, didarUserPicPath } from "./didar-view";
import { hydrateDidarRecord } from "./didar-resolve";
import { listDidarDealDocuments, type DidarInvoiceView } from "./didar-invoice";
import { resolvedCustomerAccount } from "./customer-access";
import { didarSearchFilter } from "./didar-grid-query";
import { toEnglishDigits } from "./password";
import { savePurchaseFiles, formatPurchaseAttachmentsForDidar, purchaseAttachmentSummaryUrls, readPurchaseFile, type PurchaseAttachment } from "./purchase-files";
import { addDidarDealNoteWithFiles } from "./didar-activity";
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

  if (!items.length) {
    throw new HttpError("حداقل یک محصول انتخاب کنید.", 400);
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

  const wanted = parsePurchaseItems(rawItems);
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
  const trimmedNote = String(note || "").trim().slice(0, 500);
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
    ...lines,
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

export async function listPurchaseRequests(customerMongoId: string, customerDidarId = "") {
  if (customerDidarId) {
    await refreshPurchaseStatuses(customerMongoId, customerDidarId).catch(() => undefined);
  }
  return PurchaseRequest.find({ customerMongoId }).sort({ createdAt: -1 }).limit(50).lean();
}

export type PurchaseRequestLive = {
  code: string;
  price: number;
  lastUpdate: string;
  error: boolean;
};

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
    return { ...row, live, invoices: [] as DidarInvoiceView[] };
  }

  try {
    const deal = await getDidarDeal(dealId);
    if (!deal) {
      return { ...row, live, invoices: [] as DidarInvoiceView[] };
    }
    const fields = dealFields(deal);
    const [next, pipelineTitle, invoices] = await Promise.all([
      applyDidarDealStatus(row._id, fields, row),
      didarPipelineTitle(String(fields.PipelineId ?? "")),
      listDidarDealDocuments(dealId, fields),
    ]);
    live.code = String(fields.Code ?? "").trim();
    live.price = Number(fields.FinalAdjustmentPrice ?? fields.Price) || 0;
    live.lastUpdate = String(fields.LastUpdateTime ?? fields.LastUpdate ?? "");
    const hydrated = await hydrateDidarRecord(fields);
    const ownerId = ownerIdFromRecord(hydrated);
    if (ownerId) {
      const ownerDoc = await DidarUser.findOne({ $or: [{ Id: ownerId }, { UserId: ownerId }] }).lean();
      if (ownerDoc) {
        const current = hydrated.Owner && typeof hydrated.Owner === "object" && !Array.isArray(hydrated.Owner)
          ? (hydrated.Owner as Record<string, unknown>)
          : {};
        hydrated.Owner = { ...current, ...toDidarView(ownerDoc) };
      }
    }
    return {
      ...row,
      status: next.status,
      pipelineStageTitle: next.pipelineStageTitle,
      live,
      invoices,
      didar: presentDidarDeal(hydrated, {
        stageTitle: next.pipelineStageTitle,
        pipelineTitle,
      }),
    };
  } catch {
    live.error = true;
    return { ...row, live, invoices: [] as DidarInvoiceView[] };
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
