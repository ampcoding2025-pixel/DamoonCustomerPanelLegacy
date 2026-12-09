import mongoose from "mongoose";
import { DidarCustomer } from "../models/didar-customer";
import { DidarProduct } from "../models/didar-product";
import { PurchaseRequest } from "../models/purchase-request";
import { DidarUser, type DidarRecord } from "../models/didar-user";
import {
  SaveDidarDeal,
  PickDefaultDealPipeline,
  ResolveDidarOwnerId,
  DidarEmptyGuid,
  IsUsableDidarId,
  GetDidarDeal,
  GetDidarDealLive,
  GetDidarDealSynced,
  SearchDidarDealsByContact,
  SearchCustomerDidarDeals,
  SearchDidarDealsByContactSynced,
  NormalizeDidarDealStatus,
  DidarStageTitle,
  DidarPipelineTitle,
  AccountingQuoteId,
  GetDidarAccountingQuote,
} from "./didar";
import { HttpError } from "./http-error";
import { IsDidarTrue, OwnerIdFromRecord, PresentDidarDeal, ResolveDidarAssetUrl, ToDidarView, DidarUserPicPath } from "./didar-view";
import { HydrateDidarRecord } from "./didar-resolve";
import { IsDidarProforma, IsOpenProforma, ListDidarDealDocuments, ListDidarDealDocumentsSynced, PresentProformaSheet, type DidarInvoiceView } from "./didar-invoice";
import { LoadSqlInvoices } from "./sql-invoices";
import { PresentSqlInvoiceCard } from "./customer-finance";
import type { ProformaDecisionKind, ProformaDecisionView, ProformaSheetView } from "@/types/didar";
import { ResolvedCustomerAccount, type CustomerAccountForm } from "./customer-access";
import { NotifyExpertPurchaseRequest } from "./bale";
import { AddDidarDealNoteWithFiles, SaveDidarDealNote } from "./didar-activity";
import { DidarSearchFilter } from "./didar-grid-query";
import { ToEnglishDigits } from "./password";
import { SavePurchaseFiles, FormatPurchaseAttachmentsForDidar, PurchaseAttachmentSummaryUrls, ReadPurchaseFile, type PurchaseAttachment } from "./purchase-files";
import { InvalidateDidarCustomerCache, IsSameCacheDay } from "./cache";
import config from "../config";
import { PURCHASE_STATUS_DELETED, IsVisiblePurchaseStatus } from "./purchase-sync";
import { CATALOG_ITEM_PREFIX, FindCatalogItems, ListFileCatalogPage, MatchDidarProducts } from "./product-catalog";

export { PURCHASE_STATUS_DELETED, IsVisiblePurchaseStatus } from "./purchase-sync";

export type CatalogProduct = {
  id: string;
  title: string;
  code: string;
  unit: string;
  unitPrice: number;
  stock: string;
  category?: string;
  /** Sheet cells keyed by the column header, so each product table keeps its own fields. */
  cells?: Record<string, string>;
  /** Didar product picture, when the synced product has one. */
  picture?: string;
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

export function FaNumber(value: unknown): string {
  return Number(value || 0).toLocaleString("fa-IR");
}

/** Won, lost, and deleted deals are closed. Their proformas stay off the open list. */
export function IsOpenDealStatus(status: unknown): boolean {
  const value = String(status || "").trim();
  if (value === PURCHASE_STATUS_DELETED) {
    return false;
  }
  return !/won|success|lost|reject|closed|deleted/i.test(value);
}

export function DealStatusLabel(status: unknown, stageTitle = ""): string {
  const value = String(status || "Pending").trim();
  if (value === PURCHASE_STATUS_DELETED) {
    return "حذف شده";
  }
  if (/won|success|closedwon/i.test(value)) {
    return "تأیید شده";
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

export function DealStatusClass(status: unknown): string {
  const value = String(status || "Pending").trim();
  if (value === PURCHASE_STATUS_DELETED) {
    return "bg-line text-muted";
  }
  if (/won|success|closedwon/i.test(value)) {
    return "bg-emerald-50 text-emerald-700";
  }
  if (/lost|reject|closedlost/i.test(value)) {
    return "bg-red-50 text-red-700";
  }
  return "bg-brand-soft text-brand";
}

export async function LoadPanelCustomer(sessionId: string): Promise<DidarRecord | null> {
  if (!sessionId) {
    return null;
  }

  const customer = await DidarCustomer.findById(sessionId).lean();
  if (!customer || !IsDidarTrue((customer as Record<string, unknown>).CanAccessToPanel)) {
    return null;
  }

  return customer as DidarRecord;
}

export function CatalogFromProduct(doc: unknown): CatalogProduct | null {
  const view = ToDidarView(doc);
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
        ? FaNumber(stockValue)
        : String(stockValue);

  const picture = ResolveDidarAssetUrl(view.PictureUrl ?? view.ImageUrl ?? view.PhotoUrl ?? view.Image);

  return {
    id,
    title,
    code: textField(view, "Code", "ItemCode"),
    unit: textField(view, "Unit"),
    unitPrice: numberField(view, "UnitPrice", "Fee1", "FinalPrice"),
    stock,
    category: textField(view, "CategoryTitle"),
    ...(picture ? { picture } : {}),
  };
}

export const CATALOG_PAGE_SIZE = 40;
export const DIDAR_PRODUCT_FILTER = { source: "didar" };
export const DIDAR_CATALOG_FILTER = { source: "didar", IsActive: { $ne: false } };

export type CatalogTableColumn = { key: string; label: string };

export type CatalogPage = {
  products: CatalogProduct[];
  page: number;
  total: number;
  done: boolean;
  /** Present for the live file catalog. One header per sheet column that has a value. */
  columns?: CatalogTableColumn[];
};

/** Customer search reads the live `products/` files (same list as /products). Staff stay on Didar ids for deal items. */
export async function ListCatalog(
  q = "",
  page = 1,
  limit = CATALOG_PAGE_SIZE,
  includeFileProducts = false,
  scope: { cat?: string; sub?: string; group?: string } = {}
): Promise<CatalogPage> {
  const term = ToEnglishDigits(q).trim();
  const size = Math.min(80, Math.max(1, Math.floor(limit) || CATALOG_PAGE_SIZE));
  const current = Math.max(1, Math.floor(page) || 1);
  if (includeFileProducts) {
    const filePage = await ListFileCatalogPage(term, current, size, scope);
    if (filePage) {
      return filePage;
    }
  }
  const filter = {
    ...DIDAR_CATALOG_FILTER,
    ...(includeFileProducts ? { source: { $in: ["didar", "file"] } } : {}),
    ...DidarSearchFilter(term, ["Title", "Code", "ItemTitle", "ItemCode", "Description", "Unit", "CategoryTitle", "SubcategoryTitle", "Id"]),
  };
  const skip = (current - 1) * size;
  const [rows, total] = await Promise.all([
    DidarProduct.find(filter).sort({ Title: 1, Code: 1 }).skip(skip).limit(size).lean(),
    DidarProduct.countDocuments(filter),
  ]);
  const products = rows.map(CatalogFromProduct).filter((item): item is CatalogProduct => Boolean(item));

  return {
    products,
    page: current,
    total,
    done: skip + rows.length >= total,
  };
}

export const MANUAL_ITEMS_LIMIT = 30;

/**
 * Products the customer typed by hand (not in the catalog), as a numbered note for the sales expert.
 * Untrusted input: invalid rows are dropped, text is trimmed and capped.
 */
export function ManualItemsNote(raw: unknown): { note: string; count: number } {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = raw.trim() ? JSON.parse(raw) : [];
    } catch {
      throw new HttpError("فهرست اقلام واردشده نامعتبر است.", 400);
    }
  }
  if (!Array.isArray(parsed)) {
    return { note: "", count: 0 };
  }
  const clean = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const lines = parsed
    .slice(0, MANUAL_ITEMS_LIMIT)
    .map((row) => {
      const record = asRecord(row);
      const title = clean(record.title, 120);
      const quantity = Math.min(9999, Math.floor(Number(ToEnglishDigits(record.quantity)) || 0));
      if (!title || quantity < 1) {
        return "";
      }
      const code = clean(record.code, 40);
      const unit = clean(record.unit, 20);
      return `${title}${code ? ` (کد ${code})` : ""} — ${FaNumber(quantity)}${unit ? ` ${unit}` : " عدد"}`;
    })
    .filter(Boolean);
  if (!lines.length) {
    return { note: "", count: 0 };
  }
  return { note: ["اقلام واردشده به‌صورت دستی:", ...lines.map((line, i) => `${FaNumber(i + 1)}. ${line}`)].join("\n"), count: lines.length };
}

export function ParsePurchaseItems(raw: unknown): PurchaseItemInput[] {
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
    const quantity = Math.floor(Number(ToEnglishDigits(record.quantity)) || 0);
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
      buffer: await ReadPurchaseFile(input.requestId, file.storedName),
      filename: file.originalName,
      mime: file.mime,
    }))
  );

  const lines = images.map((file) => `- ${file.originalName}`);
  const resultNote = ["تصاویر پیوست‌شده مشتری:", ...lines]
    .filter(Boolean)
    .join("\n");

  await AddDidarDealNoteWithFiles(
    {
      dealId: input.dealId,
      ownerId: input.ownerId,
      contactId: input.contactId,
      title: "پیوست‌های مشتری",
      resultNote,
    },
    files
  );
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Didar renders deal descriptions as HTML, so line breaks must be `<br>` rather than `\n`. */
function dealDescriptionHtml(
  items: Array<{ title: string; code: string; quantity: number; unit: string }>,
  orderedAt: Date,
  delivery: Pick<CustomerAccountForm, "invoiceAddress" | "deliveryAddress" | "receiverName" | "receiverMobile">
): string {
  const date = orderedAt.toLocaleDateString("fa-IR", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const time = orderedAt.toLocaleTimeString("fa-IR", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const list = items.length
    ? items.map((item, index) => {
        const code = item.code ? ` ( ${escapeHtml(item.code)} )` : "";
        const unit = item.unit ? ` ${escapeHtml(item.unit)}` : "";
        return `${index + 1}. ${escapeHtml(item.title)}${code} - تعداد: ${FaNumber(item.quantity)}${unit}`;
      })
    : ["از فهرست محصولات چیزی انتخاب نشده است."];
  const receiver = [delivery.receiverName, delivery.receiverMobile].filter(Boolean).join(" - ");
  const shipping = [
    delivery.invoiceAddress ? `آدرس فاکتور: ${escapeHtml(delivery.invoiceAddress)}` : "",
    delivery.deliveryAddress ? `آدرس تحویل: ${escapeHtml(delivery.deliveryAddress)}` : "",
    receiver ? `تحویل‌گیرنده: ${escapeHtml(receiver)}` : "",
  ].filter(Boolean);
  const lines = ["فهرست محصولات:", "", ...list, "", ...(shipping.length ? [...shipping, ""] : []), `در تاریخ ${date} ساعت ${time} ثبت شد`];
  return `<p>${lines.join("<br>")}</p>`;
}

export async function CreatePurchaseRequest(
  customer: DidarRecord,
  rawItems: unknown,
  note: string,
  uploaded: Array<{ buffer: Buffer; mimetype: string; size: number; originalname: string }> = [],
  baseUrl = ""
) {
  const contactId = String(customer.Id || "").trim();
  if (!contactId) {
    throw new HttpError("شناسه حساب شما یافت نشد.", 400);
  }

  // Room for a 2000-char description plus up to MANUAL_ITEMS_LIMIT hand-typed product lines.
  const trimmedNote = String(note || "").trim().slice(0, 8000);
  const wanted = ParsePurchaseItems(rawItems);
  if (!wanted.length && !trimmedNote && !uploaded.length) {
    throw new HttpError("لطفاً دست‌کم یک کالا انتخاب کنید یا توضیحی بنویسید.", 400);
  }

  const catalogCode = (id: string) => (id.startsWith(CATALOG_ITEM_PREFIX) ? id.slice(CATALOG_ITEM_PREFIX.length).trim() : "");
  const catalogCodes = wanted.map((item) => catalogCode(item.id)).filter(Boolean);
  const didarIds = wanted.filter((item) => !catalogCode(item.id)).map((item) => item.id);
  const [products, catalogItems, catalogMatches] = await Promise.all([
    didarIds.length ? DidarProduct.find({ Id: { $in: didarIds }, ...DIDAR_PRODUCT_FILTER }).lean() : Promise.resolve([]),
    FindCatalogItems(catalogCodes),
    MatchDidarProducts(catalogCodes),
  ]);
  const byId = new Map(products.map((item) => [String((item as DidarRecord).Id), CatalogFromProduct(item)]));

  const items = wanted.map((item) => {
    const code = catalogCode(item.id);
    if (code) {
      const entry = catalogItems.get(code);
      if (!entry) {
        throw new HttpError("یکی از محصولات انتخاب‌شده در کاتالوگ یافت نشد.", 400);
      }
      const didar = catalogMatches[code];
      return {
        productId: didar?.id || item.id,
        title: entry.title,
        code,
        unit: entry.unit || didar?.unit || "",
        unitPrice: didar?.unitPrice || 0,
        quantity: item.quantity,
      };
    }
    const product = byId.get(item.id);
    if (!product) {
      throw new HttpError("یکی از محصولات انتخاب‌شده یافت نشد.", 400);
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

  const account = ResolvedCustomerAccount(customer);
  const title = `معامله — ${account.displayName}`;
  const view = ToDidarView(customer);
  const [pipeline, ownerId] = await Promise.all([
    PickDefaultDealPipeline(),
    ResolveDidarOwnerId(OwnerIdFromRecord(view)),
  ]);

  const companyIdRaw = companyIdFrom(view);
  const companyId = companyIdRaw && companyIdRaw !== DidarEmptyGuid ? companyIdRaw : DidarEmptyGuid;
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
    attachments = await SavePurchaseFiles(requestId, uploaded);
    await PurchaseRequest.updateOne({ _id: request._id }, { $set: { attachments } });
  }

  const nonImageAttachments = attachments.filter((file) => !String(file.mime || "").toLowerCase().startsWith("image/"));
  const description = dealDescriptionHtml(items, new Date(), account);

  const deal: Record<string, unknown> = {
    OwnerId: ownerId,
    PersonId: contactId,
    ContactId: contactId,
    CompanyId: companyId,
    SourceId: DidarEmptyGuid,
    PipelineId: pipelineId,
    PipelineStageId: stageId,
    LostReasonId: DidarEmptyGuid,
    CreatorId: ownerId,
    Title: title,
    Description: description,
    Price: String(price || 0),
    VisibilityType: "Owner",
    Status: "Pending",
  };

  const fieldKey = config.didarDealAttachmentsField;
  const fieldValue = PurchaseAttachmentSummaryUrls(attachments, baseUrl, requestId);
  if (fieldKey && fieldValue) {
    deal.Fields = { [fieldKey]: fieldValue };
  }

  const saved = await SaveDidarDeal(
    deal,
    items
      .filter((item) => IsUsableDidarId(item.productId))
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
  await InvalidateDidarCustomerCache(contactId, saved.id);
  await PurchaseRequest.updateOne({ _id: request._id }, { $set: { didarDealId: saved.id } });

  const portalNote = [
    "این سفارش از طریق پورتال مشتریان اضافه شد.",
    trimmedNote ? `\nیادداشت مشتری:\n${trimmedNote}` : "",
    nonImageAttachments.length
      ? `\n${FormatPurchaseAttachmentsForDidar(nonImageAttachments, baseUrl, requestId)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  await SaveDidarDealNote({
    dealId: saved.id,
    ownerId,
    contactId,
    title: "سفارش از پورتال مشتریان",
    resultNote: portalNote,
  }).catch(() => undefined);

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
    const notified = await NotifyExpertPurchaseRequest({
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

function DealFields(deal: Record<string, unknown>): Record<string, unknown> {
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
  const fields = DealFields(deal);
  const status =
    NormalizeDidarDealStatus(fields.Status ?? fields.DealStatus ?? fields.status) ||
    String(previous?.status || "Pending");
  const pipelineStageTitle =
    String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim() ||
    (await DidarStageTitle(String(fields.PipelineStageId ?? fields.pipelineStageId ?? ""))) ||
    String(previous?.pipelineStageTitle || "");
  if (
    previous &&
    previous.status === status &&
    String(previous.pipelineStageTitle || "") === pipelineStageTitle &&
    IsSameCacheDay(previous.statusSyncedAt)
  ) {
    return { status, pipelineStageTitle };
  }
  await PurchaseRequest.updateOne(
    { _id: requestId },
    { $set: { status, pipelineStageTitle, statusSyncedAt: new Date() } }
  );
  return { status, pipelineStageTitle };
}

export async function RefreshPurchaseStatuses(customerMongoId: string, customerDidarId: string): Promise<void> {
  const rows = await PurchaseRequest.find({
    customerMongoId,
    didarDealId: { $nin: ["", null] },
  })
    .select("didarDealId status pipelineStageTitle statusSyncedAt")
    .lean();
  if (!rows.length) {
    return;
  }

  const stale = rows.filter((row) => !IsSameCacheDay(row.statusSyncedAt));
  if (!stale.length) {
    return;
  }

  let deals: Record<string, unknown>[] = [];
  try {
    deals = await SearchDidarDealsByContact(customerDidarId);
  } catch {
    deals = [];
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const deal of deals) {
    const fields = DealFields(deal);
    const id = IsUsableDidarId(fields.Id ?? fields.id ?? deal.Id ?? deal.id).toLowerCase();
    if (id) {
      byId.set(id, fields);
    }
  }

  const missing = stale.filter((row) => !byId.has(String(row.didarDealId || "").toLowerCase()));
  const skipped = new Set(missing.slice(20).map((row) => String(row._id)));
  await Promise.all(
    missing.slice(0, 20).map(async (row) => {
      try {
        const deal = await GetDidarDeal(String(row.didarDealId || ""));
        const fields = deal ? DealFields(deal) : null;
        const id = IsUsableDidarId(fields?.Id ?? fields?.id ?? row.didarDealId).toLowerCase();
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
        if (row.status !== PURCHASE_STATUS_DELETED) {
          await PurchaseRequest.updateOne(
            { _id: row._id },
            {
              $set: {
                status: PURCHASE_STATUS_DELETED,
                pipelineStageTitle: "حذف شده",
                statusSyncedAt: new Date(),
              },
            }
          );
        }
        return;
      }
      await applyDidarDealStatus(row._id, deal, row);
    })
  );
}

export function CustomerDealTitle(code: unknown): string {
  const text = String(code ?? "").trim();
  return text ? `معامله ${text}` : "معامله";
}

function isRemovedDidarDeal(fields: Record<string, unknown>): boolean {
  const deleted = fields.IsDeleted ?? fields.isDeleted;
  if (deleted === true || deleted === 1 || deleted === "1" || deleted === "true") {
    return true;
  }
  const status = String(fields.Status ?? fields.DealStatus ?? fields.status ?? "");
  return /deleted|حذف/i.test(status);
}

function dealBelongsToContact(fields: Record<string, unknown>, contactId: string): boolean {
  const key = contactId.toLowerCase();
  const personId = IsUsableDidarId(fields.PersonId ?? fields.ContactId);
  const contactIds = Array.isArray(fields.ContactIds)
    ? fields.ContactIds.map((value) => IsUsableDidarId(value)).filter(Boolean)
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

export async function ListPurchaseRequests(customerMongoId: string, customerDidarId = "") {
  const contactId = IsUsableDidarId(customerDidarId);
  const localRows = await PurchaseRequest.find({ customerMongoId }).sort({ createdAt: -1 }).limit(100).lean();

  const localByDealId = new Map<string, (typeof localRows)[number]>();
  const pendingLocal: typeof localRows = [];
  for (const row of localRows) {
    const dealId = IsUsableDidarId(row.didarDealId);
    if (dealId) {
      localByDealId.set(dealId.toLowerCase(), row);
    } else if (IsVisiblePurchaseStatus(row.status)) {
      pendingLocal.push(row);
    }
  }

  if (!contactId) {
    return pendingLocal.map((row) => ({
      ...row,
      title: CustomerDealTitle(""),
      displayCode: "",
      detailPath: `/purchase-requests/${String(row._id || "")}`,
    })) as PurchaseHistoryRow[];
  }

  let live = false;
  let sourceDeals: Record<string, unknown>[] = [];
  try {
    const result = await SearchCustomerDidarDeals(contactId);
    live = result.live;
    sourceDeals = result.deals;
  } catch {
    live = false;
    sourceDeals = [];
  }
  if (!live) {
    sourceDeals = await SearchDidarDealsByContactSynced(contactId, [...localByDealId.keys()]);
  }

  const dealById = new Map<string, Record<string, unknown>>();
  for (const deal of sourceDeals) {
    const fields = DealFields(deal);
    const id = IsUsableDidarId(fields.Id ?? fields.id ?? deal.Id ?? deal.id);
    if (!id || isRemovedDidarDeal(fields)) {
      continue;
    }
    if (dealBelongsToContact(fields, contactId) || localByDealId.has(id.toLowerCase())) {
      dealById.set(id.toLowerCase(), { ...fields, Id: id });
    }
  }

  if (live) {
    const removed = [...localByDealId.entries()].filter(
      ([key, row]) => !dealById.has(key) && IsVisiblePurchaseStatus(row.status)
    );
    await Promise.all(
      removed.map(([, row]) =>
        PurchaseRequest.updateOne(
          { _id: row._id },
          {
            $set: {
              status: PURCHASE_STATUS_DELETED,
              pipelineStageTitle: "حذف شده",
              statusSyncedAt: new Date(),
            },
          }
        )
      )
    );
  }

  const rows: PurchaseHistoryRow[] = [];

  for (const [key, fields] of dealById) {
    const dealId = IsUsableDidarId(fields.Id ?? key);
    if (!dealId) {
      continue;
    }
    const local = localByDealId.get(dealId.toLowerCase());
    if (!live && local && !IsVisiblePurchaseStatus(local.status)) {
      continue;
    }
    const code = String(fields.Code ?? "").trim();
    const status =
      NormalizeDidarDealStatus(fields.Status ?? fields.DealStatus ?? fields.status) || String(local?.status || "Pending");
    let pipelineStageTitle = String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim();
    if (!pipelineStageTitle) {
      pipelineStageTitle =
        (await DidarStageTitle(String(fields.PipelineStageId ?? fields.pipelineStageId ?? ""))) ||
        String(local?.pipelineStageTitle || "");
    }

    rows.push({
      ...(local || {}),
      _id: local?._id || dealId,
      didarDealId: dealId,
      title: CustomerDealTitle(code),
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
      title: CustomerDealTitle(""),
      displayCode: "",
      detailPath: `/purchase-requests/${String(local._id || "")}`,
    });
  }

  rows.sort((a, b) => {
    const idA = IsUsableDidarId(a.didarDealId);
    const idB = IsUsableDidarId(b.didarDealId);
    const dealA = idA ? dealById.get(idA.toLowerCase()) : undefined;
    const dealB = idB ? dealById.get(idB.toLowerCase()) : undefined;
    const ta = dealA ? dealRowTime(dealA, a.createdAt as string | Date | undefined) : dealRowTime({}, a.createdAt as string | Date | undefined);
    const tb = dealB ? dealRowTime(dealB, b.createdAt as string | Date | undefined) : dealRowTime({}, b.createdAt as string | Date | undefined);
    return tb - ta;
  });

  return rows.filter((row) => IsVisiblePurchaseStatus(row.status));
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

export function FormatPurchaseHistoryForApi(rows: PurchaseHistoryRow[]): PurchaseHistoryItem[] {
  return rows.map((row) => ({
    id: String(row._id || ""),
    title: String(row.title || "معامله"),
    displayCode: String(row.displayCode || ""),
    detailPath: String(row.detailPath || `/purchase-requests/${String(row._id || "")}`),
    createdAt: row.createdAt ? new Date(row.createdAt as string | Date).toISOString() : "",
    status: String(row.status || "Pending"),
    pipelineStageTitle: String(row.pipelineStageTitle || ""),
    statusLabel: DealStatusLabel(row.status, row.pipelineStageTitle),
    statusClass: DealStatusClass(row.status),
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

export const PURCHASE_HISTORY_PAGE_SIZE = 6;

export type PurchaseHistoryPage = {
  requests: PurchaseHistoryItem[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
};

export async function ListPurchaseHistoryPageForCustomer(
  customerMongoId: string,
  customerDidarId = "",
  page = 1
): Promise<PurchaseHistoryPage> {
  const rows = (await ListPurchaseRequests(customerMongoId, customerDidarId)).filter((row) => {
    const label = DealStatusLabel(row.status, row.pipelineStageTitle);
    return label !== "تأیید شده" && label !== "رد شده";
  });
  const limit = PURCHASE_HISTORY_PAGE_SIZE;
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / limit) || 1);
  const safePage = Math.min(Math.max(1, Math.floor(Number(page) || 1)), pageCount);
  const start = (safePage - 1) * limit;

  return {
    requests: FormatPurchaseHistoryForApi(rows.slice(start, start + limit)),
    total,
    page: safePage,
    limit,
    pageCount,
  };
}

export async function ListPurchaseHistoryForCustomer(customerMongoId: string, customerDidarId = "") {
  const result = await ListPurchaseHistoryPageForCustomer(customerMongoId, customerDidarId, 1);
  return result.requests;
}

export type PurchaseRequestLive = {
  code: string;
  price: number;
  lastUpdate: string;
  error: boolean;
};

async function loadDidarDealForCustomer(dealId: string): Promise<{ deal: Record<string, unknown>; live: boolean } | null> {
  try {
    const live = await GetDidarDealLive(dealId);
    if (live) {
      return { deal: live, live: true };
    }
  } catch {
    /* fall back to the locally persisted copy */
  }
  const synced = await GetDidarDealSynced(dealId);
  return synced ? { deal: synced, live: false } : null;
}

async function hydratePurchaseFromDidarDeal(
  row: Record<string, unknown>,
  deal: Record<string, unknown>,
  purchaseLive = false
): Promise<Record<string, unknown>> {
  const fields = DealFields(deal);
  const dealId = IsUsableDidarId(fields.Id ?? row.didarDealId);
  const live: PurchaseRequestLive = { code: "", price: 0, lastUpdate: "", error: false };
  const [next, pipelineTitle, invoices] = await Promise.all([
    row._id && mongoose.isValidObjectId(String(row._id))
      ? applyDidarDealStatus(row._id, fields, row)
      : Promise.resolve({
          status: NormalizeDidarDealStatus(fields.Status ?? fields.DealStatus ?? fields.status) || String(row.status || "Pending"),
          pipelineStageTitle:
            String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim() || String(row.pipelineStageTitle || ""),
        }),
    DidarPipelineTitle(String(fields.PipelineId ?? "")),
    dealId
      ? ListDidarDealDocuments(dealId, fields).catch(() => ListDidarDealDocumentsSynced(dealId))
      : Promise.resolve([] as DidarInvoiceView[]),
  ]);
  const openProformas = IsOpenDealStatus(next.status) ? invoices.filter(IsOpenProforma) : [];
  let officialInvoices: DidarInvoiceView[] = [];
  if (dealId) {
    try {
      officialInvoices = (await LoadSqlInvoices([dealId])).map(PresentSqlInvoiceCard);
    } catch {
      officialInvoices = [];
    }
  }
  live.code = String(fields.Code ?? "").trim();
  live.price = Number(fields.FinalAdjustmentPrice ?? fields.Price) || 0;
  live.lastUpdate = String(fields.LastUpdateTime ?? fields.LastUpdate ?? "");
  const hydrated = await HydrateDidarRecord(fields);
  const ownerId = OwnerIdFromRecord(hydrated);
  if (ownerId) {
    const ownerDoc = await DidarUser.findOne({ $or: [{ Id: ownerId }, { UserId: ownerId }] }).lean();
    if (ownerDoc) {
      const current =
        hydrated.Owner && typeof hydrated.Owner === "object" && !Array.isArray(hydrated.Owner)
          ? (hydrated.Owner as Record<string, unknown>)
          : {};
      hydrated.Owner = { ...current, ...ToDidarView(ownerDoc) };
    }
  }
  return {
    ...row,
    title: CustomerDealTitle(live.code),
    displayCode: live.code,
    status: next.status,
    pipelineStageTitle: next.pipelineStageTitle,
    live,
    invoices: [...openProformas, ...officialInvoices],
    didar: PresentDidarDeal(hydrated, {
      stageTitle: next.pipelineStageTitle,
      pipelineTitle,
    }),
  };
}

export async function GetPurchaseRequest(id: string, customerMongoId: string) {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  const row = await PurchaseRequest.findOne({ _id: id, customerMongoId }).lean();
  if (!row || !IsVisiblePurchaseStatus(row.status)) {
    return null;
  }

  const live: PurchaseRequestLive = { code: "", price: 0, lastUpdate: "", error: false };
  const dealId = String(row.didarDealId || "").trim();
  if (!dealId) {
    return { ...row, title: CustomerDealTitle(""), live, invoices: [] as DidarInvoiceView[] };
  }

  try {
    const loaded = await loadDidarDealForCustomer(dealId);
    if (!loaded) {
      return null;
    }
    return hydratePurchaseFromDidarDeal(row as Record<string, unknown>, loaded.deal, loaded.live);
  } catch {
    live.error = true;
    return { ...row, title: CustomerDealTitle(""), live, invoices: [] as DidarInvoiceView[] };
  }
}

export async function GetPurchaseRequestByDealId(dealId: string, customerMongoId: string, customerDidarId: string) {
  const id = IsUsableDidarId(dealId);
  const contactId = IsUsableDidarId(customerDidarId);
  if (!id || !contactId) {
    return null;
  }

  const local = await PurchaseRequest.findOne({ customerMongoId, didarDealId: new RegExp(`^${id}$`, "i") }).lean();
  if (local) {
    return GetPurchaseRequest(String(local._id || ""), customerMongoId);
  }

  try {
    const loaded = await loadDidarDealForCustomer(id);
    if (!loaded) {
      return null;
    }
    const fields = DealFields(loaded.deal);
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
      loaded.deal,
      loaded.live
    );
  } catch {
    return null;
  }
}

export async function GetDealOwnerPicturePath(requestId: string, customerMongoId: string): Promise<string> {
  if (!mongoose.isValidObjectId(requestId)) {
    return "";
  }
  const row = await PurchaseRequest.findOne({ _id: requestId, customerMongoId }).select("didarDealId").lean();
  const dealId = String((row as { didarDealId?: unknown } | null)?.didarDealId || "").trim();
  if (!dealId) {
    return "";
  }
  const deal = await GetDidarDeal(dealId).catch(() => null);
  if (!deal) {
    return "";
  }
  const fields = DealFields(deal);
  const ownerId = OwnerIdFromRecord(fields);
  if (!ownerId) {
    return "";
  }
  const ownerDoc = await DidarUser.findOne({ $or: [{ Id: ownerId }, { UserId: ownerId }] }).lean();
  if (!ownerDoc) {
    return "";
  }
  const view = ToDidarView(ownerDoc);
  if (!IsDidarTrue(view.HasPicture)) {
    return "";
  }
  return DidarUserPicPath(view.PictureUrl);
}

function contactIdFromDealFields(fields: Record<string, unknown>, fallback: string): string {
  const direct = IsUsableDidarId(fields.PersonId ?? fields.ContactId);
  if (direct) {
    return direct;
  }
  const contactIds = Array.isArray(fields.ContactIds) ? fields.ContactIds : [];
  for (const entry of contactIds) {
    const id = IsUsableDidarId(entry);
    if (id) {
      return id;
    }
  }
  return IsUsableDidarId(fallback) || fallback;
}

function formatCustomerRatingStars(rating: number): string {
  const value = Math.min(5, Math.max(1, Math.floor(Number(rating) || 0)));
  return `${"★".repeat(value)}${"☆".repeat(5 - value)}`;
}

export async function SubmitCustomerPurchaseReview(
  customerMongoId: string,
  customerDidarId: string,
  customerName: string,
  target: { requestId?: string; dealId?: string },
  rating: number,
  reviewText: string
): Promise<{ rating: number; review: string; reviewedAt: string }> {
  const ratingValue = Math.min(5, Math.max(1, Math.floor(Number(rating) || 0)));
  if (!ratingValue) {
    throw new HttpError("لطفاً امتیازی بین ۱ تا ۵ انتخاب کنید.", 400);
  }

  const review = String(reviewText || "").trim().slice(0, 500);
  const requestId = String(target.requestId || "").trim();
  const dealIdParam = IsUsableDidarId(target.dealId);

  let row = requestId && mongoose.isValidObjectId(requestId)
    ? await PurchaseRequest.findOne({ _id: requestId, customerMongoId }).lean()
    : null;

  if (!row && dealIdParam) {
    row = await PurchaseRequest.findOne({ customerMongoId, didarDealId: new RegExp(`^${dealIdParam}$`, "i") }).lean();
  }

  let dealId = dealIdParam || IsUsableDidarId(row?.didarDealId);
  if (!dealId) {
    throw new HttpError("این سفارش هنوز به پرونده خرید متصل نیست.", 400);
  }

  if (Number(row?.customerRating) > 0) {
    throw new HttpError("شما قبلاً برای این سفارش امتیاز ثبت کرده‌اید.", 400);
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
      throw new HttpError("شما قبلاً برای این سفارش امتیاز ثبت کرده‌اید.", 400);
    }
  }

  const contactId = IsUsableDidarId(customerDidarId);
  if (!contactId) {
    throw new HttpError("حساب شما مشخص نیست.", 400);
  }

  const loaded = await loadDidarDealForCustomer(dealId);
  if (!loaded) {
    throw new HttpError("سفارش یافت نشد.", 404);
  }

  const fields = DealFields(loaded.deal);
  if (!dealBelongsToContact(fields, contactId)) {
    throw new HttpError("شما به این سفارش دسترسی ندارید.", 403);
  }

  const hydrated = await HydrateDidarRecord(fields);
  const ownerId = await ResolveDidarOwnerId(OwnerIdFromRecord(hydrated));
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

  const note = await SaveDidarDealNote({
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
          title: CustomerDealTitle(code),
          note: "",
          status: NormalizeDidarDealStatus(fields.Status ?? fields.DealStatus ?? fields.status) || "Pending",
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

const PROFORMA_DECISION_LABEL: Record<ProformaDecisionKind, string> = { approved: "تأیید شده", rejected: "رد شده" };

type StoredProformaDecision = { quoteId?: unknown; decision?: unknown; note?: unknown; decidedAt?: unknown };

function presentProformaDecision(entry: StoredProformaDecision | undefined): ProformaDecisionView | null {
  const decision = String(entry?.decision || "") as ProformaDecisionKind;
  if (!entry || !PROFORMA_DECISION_LABEL[decision]) {
    return null;
  }
  const at = new Date(String(entry.decidedAt || ""));
  return {
    decision,
    label: PROFORMA_DECISION_LABEL[decision],
    note: String(entry.note || ""),
    decidedAt: Number.isNaN(at.getTime()) ? "" : at.toLocaleString("fa-IR"),
  };
}

/** Loads a Didar quote through our backend and proves it belongs to one of the customer's deals. */
async function loadOwnedProforma(customerMongoId: string, customerDidarId: string, rawQuoteId: unknown) {
  const quoteId = AccountingQuoteId(ToEnglishDigits(String(rawQuoteId ?? "")));
  const notFound = new HttpError("پیش‌فاکتور یافت نشد.", 404);
  if (!quoteId) {
    throw notFound;
  }

  const row = await GetDidarAccountingQuote(quoteId);
  if (!row || !IsDidarProforma(row)) {
    throw notFound;
  }
  const deal = (row.Deal && typeof row.Deal === "object" ? row.Deal : {}) as Record<string, unknown>;
  const dealId = IsUsableDidarId(row.DealId) || IsUsableDidarId(deal.Id);
  if (!dealId) {
    throw notFound;
  }

  const contactId = IsUsableDidarId(customerDidarId);
  const local = await PurchaseRequest.findOne({ customerMongoId, didarDealId: new RegExp(`^${dealId}$`, "i") }).lean();
  let fields: Record<string, unknown> | null = null;
  if (!local) {
    const loaded = contactId ? await loadDidarDealForCustomer(dealId) : null;
    fields = loaded ? DealFields(loaded.deal) : null;
    // 404 rather than 403 so quote ids of other customers are not confirmed to exist.
    if (!fields || !dealBelongsToContact(fields, contactId)) {
      throw notFound;
    }
  }

  return { quoteId: String(quoteId), row, deal, dealId, contactId, local, fields };
}

/** Proforma sheet for the customer page: Didar data fetched server-side plus the customer's stored decision. */
export async function LoadCustomerProforma(
  customerMongoId: string,
  customerDidarId: string,
  rawQuoteId: unknown
): Promise<ProformaSheetView> {
  const { quoteId, row, deal, dealId, local } = await loadOwnedProforma(customerMongoId, customerDidarId, rawQuoteId);

  const ownerId = IsUsableDidarId(deal.OwnerId ?? row.CreatorId);
  const ownerDoc = ownerId ? await DidarUser.findOne({ $or: [{ Id: ownerId }, { UserId: ownerId }] }).lean() : null;
  const owner = ownerDoc ? ToDidarView(ownerDoc) : {};

  const decisions = ((local as { proformaDecisions?: StoredProformaDecision[] } | null)?.proformaDecisions || []);
  return {
    ...PresentProformaSheet(row, {
      expertName: String(owner.DisplayName || ""),
      expertPhone: String(owner.MobilePhone || owner.WorkPhone || ""),
      dealTitle: local ? String(local.title || "") : CustomerDealTitle(""),
      dealHref: local?._id ? `/purchase-requests/${String(local._id)}` : `/purchase-requests/deals/${dealId}`,
    }),
    decision: presentProformaDecision(decisions.find((entry) => String(entry.quoteId) === quoteId)),
  };
}

/** Records the customer's approve/reject answer locally and as a note on the Didar deal. */
export async function DecideCustomerProforma(
  customerMongoId: string,
  customerDidarId: string,
  customerName: string,
  rawQuoteId: unknown,
  rawDecision: unknown,
  noteText: unknown
): Promise<ProformaDecisionView> {
  const decision = String(rawDecision || "") as ProformaDecisionKind;
  if (!PROFORMA_DECISION_LABEL[decision]) {
    throw new HttpError("لطفاً تأیید یا رد پیش‌فاکتور را انتخاب کنید.", 400);
  }
  const note = String(noteText ?? "").trim().slice(0, 500);

  const { quoteId, row, deal, dealId, contactId, local, fields } = await loadOwnedProforma(customerMongoId, customerDidarId, rawQuoteId);
  if (row.IsCanceled === true || row.IsDeleted === true) {
    throw new HttpError("این پیش‌فاکتور لغو شده است.", 400);
  }
  const already = await PurchaseRequest.exists({ customerMongoId, didarDealId: new RegExp(`^${dealId}$`, "i"), "proformaDecisions.quoteId": quoteId });
  if (already) {
    throw new HttpError("قبلاً برای این پیش‌فاکتور پاسخ ثبت شده است.", 400);
  }

  const dealFields = fields || { ...deal, Id: dealId };
  const ownerId = await ResolveDidarOwnerId(IsUsableDidarId(deal.OwnerId) || OwnerIdFromRecord(await HydrateDidarRecord(dealFields)));
  const number = String(row.QuoteFormattedNumber || row.QuoteNumber || quoteId);
  const label = PROFORMA_DECISION_LABEL[decision];
  const activity = await SaveDidarDealNote({
    dealId,
    ownerId,
    contactId: contactIdFromDealFields(dealFields, contactId),
    title: `پاسخ مشتری به پیش‌فاکتور ${number}: ${label}`,
    resultNote: [
      `پیش‌فاکتور ${number} توسط مشتری ${label}.`,
      `مشتری: ${String(customerName || "").trim() || "مشتری باشگاه دامون"}`,
      note ? `\nتوضیح مشتری:\n${note}` : "",
      "\nثبت‌شده از پنل باشگاه مشتریان دامون",
    ]
      .filter(Boolean)
      .join("\n"),
  });

  const entry = { quoteId, decision, note, decidedAt: new Date(), didarActivityId: activity.id };
  if (local?._id) {
    await PurchaseRequest.updateOne({ _id: local._id, customerMongoId }, { $push: { proformaDecisions: entry } });
  } else {
    await PurchaseRequest.findOneAndUpdate(
      { customerMongoId, didarDealId: dealId },
      {
        $push: { proformaDecisions: entry },
        $setOnInsert: {
          customerDidarId: contactId,
          title: CustomerDealTitle(String(dealFields.Code ?? "")),
          note: "",
          status: NormalizeDidarDealStatus(dealFields.Status ?? dealFields.DealStatus) || "Pending",
          pipelineStageTitle: String(dealFields.PipelineStageTitle ?? dealFields.StageTitle ?? "").trim(),
          items: [],
          attachments: [],
        },
      },
      { upsert: true }
    );
  }

  return presentProformaDecision(entry) as ProformaDecisionView;
}
