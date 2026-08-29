import { DidarUser } from "../models/didar-user";
import { DidarCompany } from "../models/didar-company";
import { DidarCustomer } from "../models/didar-customer";
import { DidarProduct } from "../models/didar-product";
import { DidarLookup } from "../models/didar-lookup";
import {
  DIDAR_EMPTY_GUID,
  didarApi,
  didarList,
  getDidarDeal,
  getDidarPipelines,
  isUsableDidarId,
  unpackDidarRecord,
  upsertDidarDocuments,
} from "./didar";
import { CUSTOMER_LOCAL_KEYS } from "./customer-access";
import { cacheDay, onCacheFlush } from "./cache";

const SKIP_ID_KEYS = new Set(["Id", "id", "CurrencyId", "BizDomainId", "KeepInTouchBizdomainId", "VisibilityId", "PermissionId"]);
const LOCAL_STRIP = new Set(["_id", "__v", "createdAt", "updatedAt", "syncedAt", "password", "passwordHash", "username", "CanAccessToPanel", "lastPanelLogin", "accountProfile"]);

type IdKind =
  | "user"
  | "company"
  | "contact"
  | "product"
  | "productCategory"
  | "pipeline"
  | "stage"
  | "deal"
  | "source"
  | "lostReason"
  | "dealLabel"
  | "activityType"
  | "segment";

const KEY_KIND: Record<string, IdKind> = {
  OwnerId: "user",
  OwnerId_Old: "user",
  CreatorId: "user",
  UserId: "user",
  CompanyId: "company",
  PersonId: "contact",
  ContactId: "contact",
  ProductId: "product",
  ProductCategoryId: "productCategory",
  PipelineId: "pipeline",
  PipelineStageId: "stage",
  DealId: "deal",
  SourceId: "source",
  LostReasonId: "lostReason",
  LabelId: "dealLabel",
  ReferrerId: "contact",
  ActivityTypeId: "activityType",
  SegmentId: "segment",
};

type ListsCache = {
  day: string;
  maps: Record<string, Map<string, Record<string, unknown>>>;
};

let listsCache: ListsCache | null = null;
onCacheFlush(() => {
  listsCache = null;
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function displayTitle(row: Record<string, unknown>): string {
  for (const key of ["Title", "DisplayName", "CompanyName", "UserName", "Name", "Code"]) {
    const value = row[key];
    if (value != null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
}

function publicRecord(row: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { _resolved: true };
  for (const [key, value] of Object.entries(row)) {
    if (LOCAL_STRIP.has(key) || key === "_resolved") {
      continue;
    }
    next[key] = value;
  }
  if (!next.Title && displayTitle(row)) {
    next.Title = displayTitle(row);
  }
  return next;
}

async function saveLookups(kind: string, rows: Record<string, unknown>[]): Promise<Map<string, Record<string, unknown>>> {
  const map = new Map<string, Record<string, unknown>>();
  const now = new Date();
  const docs = rows
    .map((row) => {
      const id = isUsableDidarId(row.Id ?? row.id ?? row.UserId);
      if (!id) {
        return null;
      }
      const title = displayTitle(row);
      map.set(id.toLowerCase(), publicRecord({ ...row, Id: id, Title: title || id }));
      return {
        updateOne: {
          filter: { kind, Id: id },
          update: { $set: { kind, Id: id, Title: title, payload: row, syncedAt: now } },
          upsert: true,
        },
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (docs.length) {
    await DidarLookup.bulkWrite(docs, { ordered: false }).catch(() => undefined);
  }
  return map;
}

async function ensureLists(): Promise<Record<string, Map<string, Record<string, unknown>>>> {
  const today = cacheDay();
  if (listsCache && listsCache.day === today) {
    return listsCache.maps;
  }

  const [pipelines, lostReasons, sources, labels, categories, activityTypes, segments] = await Promise.all([
    getDidarPipelines().catch(() => []),
    didarList("Deal/GetLostReasons").catch(() => []),
    didarList("Source/GetList").catch(() => []),
    didarList("Label/GetDealLabels", "GET").catch(() => []),
    didarList("product/categories").catch(() => []),
    didarList("activity/GetActivityType").catch(() => []),
    didarList("Segment/GetList").catch(() => []),
  ]);

  const stageRows: Record<string, unknown>[] = [];
  const pipelineRows: Record<string, unknown>[] = [];
  for (const pipeline of pipelines) {
    pipelineRows.push({ Id: pipeline.id, Title: pipeline.title });
    for (const stage of pipeline.stages) {
      stageRows.push({
        Id: stage.id,
        Title: stage.title,
        PipelineId: pipeline.id,
        PipelineTitle: pipeline.title,
        Index: stage.index,
      });
    }
  }

  const maps: Record<string, Map<string, Record<string, unknown>>> = {
    pipeline: await saveLookups("pipeline", pipelineRows),
    stage: await saveLookups("stage", stageRows),
    lostReason: await saveLookups("lostReason", lostReasons),
    source: await saveLookups("source", sources),
    dealLabel: await saveLookups("dealLabel", labels),
    productCategory: await saveLookups("productCategory", categories),
    activityType: await saveLookups("activityType", activityTypes),
    segment: await saveLookups("segment", segments),
  };

  listsCache = { day: today, maps };
  return maps;
}

async function fromLookup(kind: string, id: string): Promise<Record<string, unknown> | null> {
  const lists = await ensureLists();
  const hit = lists[kind]?.get(id.toLowerCase());
  if (hit) {
    return hit;
  }
  const row = await DidarLookup.findOne({ kind, Id: id }).lean();
  if (!row) {
    return null;
  }
  const payload = isRecord(row.payload) ? row.payload : {};
  return publicRecord({ ...payload, Id: row.Id, Title: row.Title || displayTitle(payload) });
}

async function storeContact(record: Record<string, unknown>): Promise<Record<string, unknown>> {
  const type = String(record.Type ?? record._Type ?? "").trim();
  const now = new Date();
  if (/company/i.test(type)) {
    await upsertDidarDocuments(DidarCompany, [record], now);
  } else {
    await upsertDidarDocuments(DidarCustomer, [record], now, { preserveKeys: CUSTOMER_LOCAL_KEYS });
  }
  return publicRecord(record);
}

async function getContact(id: string): Promise<Record<string, unknown> | null> {
  const local =
    (await DidarCustomer.findOne({ Id: id }).lean()) || (await DidarCompany.findOne({ Id: id }).lean());
  if (local) {
    return publicRecord(local as Record<string, unknown>);
  }

  const paths = ["contact/GetContactDetail", "Contact/GetContactDetail"];
  for (const path of paths) {
    try {
      const record = unpackDidarRecord(await didarApi(path, "POST", { Id: id }));
      if (record && isUsableDidarId(record.Id ?? record.id ?? id)) {
        return storeContact({ ...record, Id: isUsableDidarId(record.Id ?? record.id) || id });
      }
    } catch {
      /* try next path */
    }
  }
  return null;
}

async function getUser(id: string): Promise<Record<string, unknown> | null> {
  const local = await DidarUser.findOne({ $or: [{ Id: id }, { UserId: id }] }).lean();
  return local ? publicRecord(local as Record<string, unknown>) : null;
}

async function getProduct(id: string): Promise<Record<string, unknown> | null> {
  const local = await DidarProduct.findOne({ Id: id }).lean();
  return local ? publicRecord(local as Record<string, unknown>) : null;
}

async function resolveKind(kind: IdKind, id: string, seen: Set<string>): Promise<Record<string, unknown> | null> {
  const key = `${kind}:${id.toLowerCase()}`;
  if (seen.has(key)) {
    return null;
  }
  seen.add(key);

  switch (kind) {
    case "pipeline":
    case "stage":
    case "source":
    case "lostReason":
    case "dealLabel":
    case "productCategory":
    case "activityType":
    case "segment":
      return fromLookup(kind, id);
    case "user":
      return getUser(id);
    case "company":
    case "contact":
      return getContact(id);
    case "product":
      return getProduct(id);
    case "deal":
      return getDidarDeal(id).then((deal) => (deal ? publicRecord(deal) : null));
    default:
      return null;
  }
}

function kindFromKey(key: string): IdKind | null {
  return KEY_KIND[key] || null;
}

function siblingHint(record: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const map: Record<string, string> = {
    PersonId: "Person",
    ContactId: "Contact",
    CompanyId: "Company",
    OwnerId: "Owner",
    CreatorId: "Creator",
    ProductId: "Product",
    ReferrerId: "Referrer",
  };
  const sibling = map[key];
  return sibling && isRecord(record[sibling]) ? record[sibling] : null;
}

async function resolveUnknown(id: string, seen: Set<string>): Promise<Record<string, unknown> | null> {
  const lists = await ensureLists();
  for (const map of Object.values(lists)) {
    const hit = map.get(id.toLowerCase());
    if (hit) {
      return hit;
    }
  }
  const lookup = await DidarLookup.findOne({ Id: id }).lean();
  if (lookup) {
    const payload = isRecord(lookup.payload) ? lookup.payload : {};
    return publicRecord({ ...payload, Id: lookup.Id, Title: lookup.Title || displayTitle(payload) });
  }
  return (
    (await getUser(id)) ||
    (await getProduct(id)) ||
    (await getContact(id)) ||
    resolveKind("deal", id, seen)
  );
}

async function resolveId(
  key: string,
  id: string,
  record: Record<string, unknown>,
  seen: Set<string>
): Promise<Record<string, unknown> | null> {
  const hint = siblingHint(record, key);
  if (hint) {
    if (key === "PersonId" || key === "ContactId" || key === "CompanyId") {
      storeContact(hint).catch(() => undefined);
    }
    return publicRecord(hint);
  }
  const kind = kindFromKey(key);
  if (kind) {
    return resolveKind(kind, id, seen);
  }
  return resolveUnknown(id, seen);
}

async function hydrateRecord(record: Record<string, unknown>, depth: number, seen: Set<string>): Promise<Record<string, unknown>> {
  const next: Record<string, unknown> = { ...record };
  const tasks: Array<Promise<void>> = [];

  for (const [key, value] of Object.entries(record)) {
    if (Array.isArray(value)) {
      if (value.every((item) => typeof item === "string" && isUsableDidarId(item))) {
        tasks.push(
          (async () => {
            const rows = await Promise.all(value.map((item) => resolveId(key === "LabelIds" ? "LabelId" : key, String(item), record, seen)));
            next[key] = rows.filter(Boolean);
          })()
        );
        continue;
      }
      if (value.every(isRecord) && depth < 2) {
        tasks.push(
          (async () => {
            next[key] = await Promise.all(value.map((item) => hydrateRecord(item, depth + 1, seen)));
          })()
        );
      }
      continue;
    }

    if (isRecord(value) && depth < 2 && !SKIP_ID_KEYS.has(key)) {
      tasks.push(
        (async () => {
          next[key] = await hydrateRecord(value, depth + 1, seen);
        })()
      );
      continue;
    }

    if (SKIP_ID_KEYS.has(key) || !isUsableDidarId(value)) {
      continue;
    }

    const id = isUsableDidarId(value);
    tasks.push(
      (async () => {
        const linked = await resolveId(key, id, record, seen);
        if (!linked) {
          return;
        }
        next[key] = depth === 0 ? await hydrateRecord(linked, depth + 1, seen) : displayTitle(linked) || id;
      })()
    );
  }

  await Promise.all(tasks);
  return next;
}

export async function hydrateDidarRecord(doc: unknown): Promise<Record<string, unknown>> {
  const record =
    doc && typeof doc === "object" && !Array.isArray(doc) ? { ...(doc as Record<string, unknown>) } : {};
  await ensureLists().catch(() => undefined);
  return hydrateRecord(record, 0, new Set());
}
