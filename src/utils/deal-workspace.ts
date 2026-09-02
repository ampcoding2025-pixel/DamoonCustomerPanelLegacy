import { DidarUser } from "../models/didar-user";
import { DidarCustomer } from "../models/didar-customer";
import { DidarCompany } from "../models/didar-company";
import { DidarInvoice } from "../models/didar-invoice";
import { PurchaseRequest } from "../models/purchase-request";
import {
  GetDidarDeal,
  GetDidarDealLive,
  GetDidarDealSynced,
  GetDidarPipelines,
  IsUsableDidarId,
  UpdateDidarDeal,
  SaveDidarAccountingInvoice,
  DidarEmptyGuid,
} from "./didar";
import { ListDidarDealDocuments, ListDidarDealDocumentsSynced, type DidarDocumentKind, type DidarInvoiceView } from "./didar-invoice";
import { HydrateDidarRecord } from "./didar-resolve";
import {
  OwnerIdFromRecord,
  PresentDidarDeal,
  ToDidarView,
  type DidarDealPresentation,
} from "./didar-view";
import { HttpError } from "./http-error";
import { InvalidateDidarCustomerCache } from "./cache";
import { CatalogFromProduct, ParsePurchaseItems, DIDAR_PRODUCT_FILTER } from "./purchase-request";
import { DidarProduct } from "../models/didar-product";
import type { DidarRecord } from "../models/didar-user";

export type DealWorkspace = {
  id: string;
  requestId: string;
  note: string;
  attachments: Array<{ id: string; originalName: string; mime: string; size: number; token?: string }>;
  didar: DidarDealPresentation | null;
  invoices: DidarInvoiceView[];
  live: { code: string; price: number; lastUpdate: string; error: boolean };
  raw: Record<string, unknown>;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function textOf(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (value != null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
}

export function DealFields(deal: Record<string, unknown>): Record<string, unknown> {
  const nested = deal.Deal;
  return nested && typeof nested === "object" && !Array.isArray(nested)
    ? (nested as Record<string, unknown>)
    : deal;
}

async function pipelineTitle(pipelineId: string): Promise<string> {
  const id = IsUsableDidarId(pipelineId);
  if (!id) {
    return "";
  }
  const pipelines = await GetDidarPipelines().catch(() => []);
  return pipelines.find((item) => item.id.toLowerCase() === id.toLowerCase())?.title || "";
}

export async function LoadDealWorkspace(dealId: string, options: { live?: boolean } = {}): Promise<DealWorkspace | null> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    return null;
  }

  const live = options.live === true;
  const liveMeta = { code: "", price: 0, lastUpdate: "", error: false };
  const request = await PurchaseRequest.findOne({ didarDealId: new RegExp(`^${id}$`, "i") })
    .select("_id note attachments")
    .lean();

  try {
    const deal = live ? await GetDidarDealLive(id) : await GetDidarDealSynced(id);
    if (!deal) {
      return null;
    }
    const fields = DealFields(deal);
    const [pipelineTitleText, invoices] = await Promise.all([
      pipelineTitle(String(fields.PipelineId ?? "")),
      live ? ListDidarDealDocuments(id, fields) : ListDidarDealDocumentsSynced(id),
    ]);
    liveMeta.code = String(fields.Code ?? "").trim();
    liveMeta.price = Number(fields.FinalAdjustmentPrice ?? fields.Price) || 0;
    liveMeta.lastUpdate = String(fields.LastUpdateTime ?? fields.LastUpdate ?? "");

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
      id,
      requestId: String((request as { _id?: unknown } | null)?._id || ""),
      note: String((request as { note?: unknown } | null)?.note || ""),
      attachments: Array.isArray((request as { attachments?: unknown } | null)?.attachments)
        ? ((request as { attachments: DealWorkspace["attachments"] }).attachments || [])
        : [],
      didar: PresentDidarDeal(hydrated, {
        stageTitle: String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim(),
        pipelineTitle: pipelineTitleText,
      }),
      invoices,
      live: liveMeta,
      raw: { ...fields, Id: id },
    };
  } catch {
    return {
      id,
      requestId: String((request as { _id?: unknown } | null)?._id || ""),
      note: String((request as { note?: unknown } | null)?.note || ""),
      attachments: [],
      didar: null,
      invoices: [],
      live: { ...liveMeta, error: true },
      raw: { Id: id },
    };
  }
}

async function resolveLineItems(rawItems: unknown) {
  const wanted = ParsePurchaseItems(rawItems);
  const products = await DidarProduct.find({
    Id: { $in: wanted.map((item) => item.id) },
    ...DIDAR_PRODUCT_FILTER,
  }).lean();
  const byId = new Map(products.map((item) => [String((item as DidarRecord).Id), CatalogFromProduct(item)]));
  return wanted.map((item) => {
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
}

function toDealItems(items: Array<{ productId: string; title: string; code: string; unit: string; unitPrice: number; quantity: number }>) {
  return items
    .filter((item) => IsUsableDidarId(item.productId))
    .map((item) => ({
      ProductId: item.productId,
      ProductCode: item.code || "",
      Description: item.title,
      Quantity: item.quantity,
      UnitPrice: item.unitPrice || 0,
      Discount: 0,
      Unit: item.unit || "",
    }));
}

export async function UpdateDealOrder(dealId: string, rawItems: unknown): Promise<{ id: string }> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    throw new HttpError("شناسه معامله نامعتبر است.", 400);
  }

  const items = await resolveLineItems(rawItems);
  const price = items.reduce((sum, item) => sum + (Number(item.unitPrice) || 0) * item.quantity, 0);
  const saved = await UpdateDidarDeal(id, { Price: String(price || 0) }, toDealItems(items));
  await PurchaseRequest.updateOne(
    { didarDealId: new RegExp(`^${id}$`, "i") },
    { $set: { items } }
  ).catch(() => undefined);

  const deal = await GetDidarDeal(id).catch(() => null);
  const fields = deal ? DealFields(deal) : {};
  await InvalidateDidarCustomerCache(String(fields.PersonId || fields.ContactId || ""), id);
  return saved;
}

function buyerInfo(person: Record<string, unknown>, company: Record<string, unknown>, preferCompany: boolean) {
  const source = preferCompany && textOf(company, "CompanyName", "DisplayName") ? company : person;
  const name =
    textOf(source, "CompanyName", "DisplayName", "FirstName") ||
    `${textOf(person, "FirstName")} ${textOf(person, "LastName")}`.trim();
  return {
    BuyerType: preferCompany && textOf(company, "CompanyName", "DisplayName") ? "Company" : "Person",
    BuyerTitle: "",
    BuyerName: name,
    BuyerEconomicCode: textOf(company, "EconomicCode", "EconomicNumber"),
    BuyerNationalCode: textOf(person, "NationalCode"),
    BuyerNationalID: textOf(company, "NationalId", "NationalID", "RegisterNumber"),
    BuyerRegistrationNumber: textOf(company, "RegistrationNumber", "RegisterNumber"),
    BuyerProvince: textOf(source, "StateTitle", "ProvinceTitle"),
    BuyerGrandCity: textOf(source, "GrandCityTitle"),
    BuyerCity: textOf(source, "CityTitle", "City"),
    BuyerPostalCode: textOf(source, "ZipCode", "PostalCode"),
    BuyerMobilePhone: textOf(person, "MobilePhone") || textOf(company, "MobilePhone"),
    BuyerFaxNumber: "",
    BuyerPhone: textOf(source, "WorkPhone", "Phone"),
    BuyerEmail: textOf(person, "Email") || textOf(company, "Email"),
  };
}

async function accountingDefaults(deal: Record<string, unknown>) {
  const bizDomainId = IsUsableDidarId(deal.BizDomainId);
  const sample = await DidarInvoice.findOne(bizDomainId ? { BizDomainId: bizDomainId } : {})
    .select("BizDomainId BizdomainProviderId CurrencyId CurrencyCode SellerInfo")
    .lean();
  const row = asRecord(sample);
  return {
    BizDomainId: bizDomainId || IsUsableDidarId(row.BizDomainId) || "",
    BizdomainProviderId: Number(deal.BizdomainProviderId ?? row.BizdomainProviderId) || undefined,
    CurrencyId: Number(deal.CurrencyId ?? row.CurrencyId) || 101180,
    CurrencyCode: textOf(deal, "CurrencyCode") || textOf(row, "CurrencyCode") || "IRR",
    SellerInfo: asRecord(row.SellerInfo),
  };
}

export async function IssueDealDocument(
  dealId: string,
  kind: DidarDocumentKind,
  actor: unknown,
  options: { expireDays?: number; note?: string; items?: unknown } = {}
): Promise<{ id: string; kind: DidarDocumentKind }> {
  const id = IsUsableDidarId(dealId);
  if (!id) {
    throw new HttpError("شناسه معامله نامعتبر است.", 400);
  }

  const deal = await GetDidarDeal(id);
  if (!deal) {
    throw new HttpError("معامله در دیدار پیدا نشد.", 404);
  }
  const fields = DealFields(deal);
  const actorRow = asRecord(actor);
  const creatorId =
    IsUsableDidarId(actorRow.UserId) ||
    IsUsableDidarId(actorRow.Id) ||
    IsUsableDidarId(fields.OwnerId) ||
    IsUsableDidarId(fields.CreatorId);
  if (!creatorId) {
    throw new HttpError("مسئول صدور سند در دیدار پیدا نشد.", 400);
  }

  const personId = IsUsableDidarId(fields.PersonId ?? fields.ContactId);
  const companyId = IsUsableDidarId(fields.CompanyId);
  const [person, company, defaults] = await Promise.all([
    personId ? DidarCustomer.findOne({ Id: personId }).lean() : null,
    companyId ? DidarCompany.findOne({ Id: companyId }).lean() : null,
    accountingDefaults(fields),
  ]);

  const lines = options.items != null
    ? await resolveLineItems(options.items)
    : (Array.isArray(fields.Items) ? fields.Items : [])
        .map((row) => {
          const item = asRecord(row);
          const product = asRecord(item.Product);
          const productId = IsUsableDidarId(item.ProductId) || IsUsableDidarId(product.Id);
          const quantity = Math.floor(Number(item.Quantity) || 0);
          if (!productId || quantity < 1) {
            return null;
          }
          return {
            productId,
            title: textOf(item, "Description", "Title") || textOf(product, "Title") || "قلم",
            code: textOf(item, "ProductCode", "Code") || textOf(product, "Code"),
            unit: textOf(item, "Unit") || textOf(product, "Unit"),
            unitPrice: Number(item.UnitPrice ?? item.Price) || 0,
            quantity,
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item));

  if (!lines.length) {
    throw new HttpError("برای صدور سند حداقل یک قلم با محصول دیدار لازم است.", 400);
  }

  const expireDays = Math.min(365, Math.max(0, Math.floor(Number(options.expireDays) || 0)));
  const note = String(options.note || "").trim().slice(0, 500);
  const invoiceType = kind === "invoice" ? "Invoice" : "Quote";
  const payload: Record<string, unknown> = {
    CreatorId: creatorId,
    DealId: id,
    InvoiceType: invoiceType,
    IssueDate: new Date().toISOString(),
    CurrencyId: defaults.CurrencyId,
    CurrencyCode: defaults.CurrencyCode,
    QuoteExpirationDays: kind === "proforma" ? expireDays || 7 : expireDays,
    Description: note,
    BuyerInfo: buyerInfo(asRecord(person), asRecord(company), Boolean(companyId)),
    Items: lines.map((item, index) => ({
      ProductId: item.productId,
      ProductCode: item.code || "",
      Title: item.title,
      Description: item.title,
      Unit: item.unit || "",
      UnitPrice: item.unitPrice || 0,
      Quantity: item.quantity,
      Discount: 0,
      DiscountType: "Amount",
      TaxPercent: 10,
      Index: index,
    })),
  };
  if (defaults.BizDomainId) {
    payload.BizDomainId = defaults.BizDomainId;
  }
  if (defaults.BizdomainProviderId) {
    payload.BizdomainProviderId = defaults.BizdomainProviderId;
  }
  if (Object.keys(defaults.SellerInfo).length) {
    payload.SellerInfo = defaults.SellerInfo;
  }

  const saved = await SaveDidarAccountingInvoice(payload);
  await InvalidateDidarCustomerCache(personId, id);
  return { id: saved.id, kind };
}

export function DocumentKindFrom(value: unknown): DidarDocumentKind {
  const text = String(value || "").trim().toLowerCase();
  if (text === "invoice" || text === "فاکتور") {
    return "invoice";
  }
  return "proforma";
}
