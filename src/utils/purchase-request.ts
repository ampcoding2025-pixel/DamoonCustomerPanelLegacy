import { DidarCustomer } from "../models/didar-customer";
import { DidarProduct } from "../models/didar-product";
import { PurchaseRequest } from "../models/purchase-request";
import type { DidarRecord } from "../models/didar-user";
import { saveDidarDeal } from "./didar";
import { HttpError } from "./http-error";
import { isDidarTrue, ownerIdFromRecord, toDidarView } from "./didar-view";
import { resolvedCustomerAccount } from "./customer-access";
import { didarSearchFilter } from "./didar-grid-query";
import { toEnglishDigits } from "./password";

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

export function dealStatusLabel(status: unknown): string {
  const value = String(status || "Pending").trim();
  if (/won|success|closedwon/i.test(value)) {
    return "تایید شده";
  }
  if (/lost|reject|closedlost/i.test(value)) {
    return "رد شده";
  }
  if (/open|progress|inprogress/i.test(value)) {
    return "در حال بررسی";
  }
  return "در انتظار بررسی";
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
  const title = textField(view, "Title", "DisplayName", "Code");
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
    code: textField(view, "Code"),
    unit: textField(view, "Unit"),
    unitPrice: numberField(view, "UnitPrice", "FinalPrice"),
    stock,
  };
}

export async function listCatalog(q = ""): Promise<CatalogProduct[]> {
  const filter = didarSearchFilter(q, ["Title", "Code", "Description", "Unit", "CategoryTitle", "Id"]);
  const rows = await DidarProduct.find(filter).sort({ Title: 1, Code: 1 }).limit(80).lean();
  return rows.map(catalogFromProduct).filter((item): item is CatalogProduct => Boolean(item));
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

export async function createPurchaseRequest(customer: DidarRecord, rawItems: unknown, note: string) {
  const contactId = String(customer.Id || "").trim();
  if (!contactId) {
    throw new HttpError("شناسه مشتری در دیدار پیدا نشد.", 400);
  }

  const wanted = parsePurchaseItems(rawItems);
  const products = await DidarProduct.find({ Id: { $in: wanted.map((item) => item.id) } }).lean();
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
  const title = `درخواست خرید باشگاه — ${account.displayName}`;
  const trimmedNote = String(note || "").trim().slice(0, 500);
  const lines = items.map((item) => {
    const price = item.unitPrice ? ` — ${faNumber(item.unitPrice)}` : "";
    const code = item.code ? ` (${item.code})` : "";
    const unit = item.unit ? ` ${item.unit}` : "";
    return `- ${item.title}${code} × ${item.quantity}${unit}${price}`;
  });
  const description = [
    "درخواست خرید از پنل باشگاه مشتریان دامون",
    "",
    "محصولات:",
    ...lines,
    trimmedNote ? `\nیادداشت مشتری:\n${trimmedNote}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const view = toDidarView(customer);
  const deal: Record<string, unknown> = {
    Title: title,
    Description: description,
    ContactId: contactId,
    PersonId: contactId,
    Status: "Pending",
    Products: items.map((item) => ({
      ProductId: item.productId,
      Title: item.title,
      Quantity: item.quantity,
      UnitPrice: item.unitPrice,
      Unit: item.unit,
      Code: item.code,
    })),
  };

  const ownerId = ownerIdFromRecord(view);
  if (ownerId) {
    deal.OwnerId = ownerId;
  }

  const companyId = companyIdFrom(view);
  if (companyId) {
    deal.CompanyId = companyId;
  }

  let saved: { id: string };
  try {
    saved = await saveDidarDeal(deal);
  } catch {
    const { Products: _products, ...withoutProducts } = deal;
    saved = await saveDidarDeal(withoutProducts);
  }
  const request = await PurchaseRequest.create({
    customerMongoId: String(customer._id || ""),
    customerDidarId: contactId,
    didarDealId: saved.id,
    title,
    note: trimmedNote,
    status: "Pending",
    items,
  });

  return request;
}

export async function listPurchaseRequests(customerMongoId: string) {
  return PurchaseRequest.find({ customerMongoId }).sort({ createdAt: -1 }).limit(50).lean();
}
