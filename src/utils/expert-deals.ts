import { DidarCustomer } from "../models/didar-customer";
import { DidarCompany } from "../models/didar-company";
import { PurchaseRequest } from "../models/purchase-request";
import { IsUsableDidarId, SearchDidarDealsByOwnerLive, SearchDidarDealsByOwnerSynced } from "./didar";
import { LoadDealWorkspace, type DealWorkspace } from "./deal-workspace";
import { ExpertDidarIds } from "./expert-access";
import { IsDebugSectionEnabledSync } from "./debug";

export const EXPERT_DEALS_PER_PAGE = 10;

export type ExpertDealRow = {
  id: string;
  title: string;
  code: string;
  status: string;
  stageTitle: string;
  customerName: string;
  companyName: string;
  price: number;
  lastUpdate: string;
  requestId: string;
};

export type ExpertDealDetail = DealWorkspace;

export type ExpertDealsPage = {
  rows: ExpertDealRow[];
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  stats: {
    total: number;
    open: number;
    won: number;
  };
};

function DealFields(deal: Record<string, unknown>): Record<string, unknown> {
  const nested = deal.Deal;
  return nested && typeof nested === "object" && !Array.isArray(nested)
    ? (nested as Record<string, unknown>)
    : deal;
}

function collectOwnerIds(deal: Record<string, unknown>): string[] {
  const owner = deal.Owner && typeof deal.Owner === "object" && !Array.isArray(deal.Owner)
    ? (deal.Owner as Record<string, unknown>)
    : {};
  return [...new Set(
    [deal.OwnerId, deal.OwnerID, owner.Id, owner.UserId, owner.UserID, deal.UserId]
      .map((value) => IsUsableDidarId(value))
      .filter(Boolean)
      .map((value) => value.toLowerCase())
  )];
}

function ownsDeal(deal: Record<string, unknown>, ownerIds: string[]): boolean {
  const owners = collectOwnerIds(deal);
  if (!owners.length) {
    return false;
  }
  const allowed = new Set(ownerIds.map((id) => id.toLowerCase()));
  return owners.some((id) => allowed.has(id));
}

export type ExpertDealFilter = "" | "open" | "won";

export async function ListExpertDeals(
  expertDoc: unknown,
  options: { page?: number; perPage?: number; status?: ExpertDealFilter; q?: string } = {}
): Promise<ExpertDealsPage> {
  const perPage = Math.max(1, Math.min(50, Number(options.perPage) || EXPERT_DEALS_PER_PAGE));
  const requestedPage = Math.max(1, Number(options.page) || 1);
  const empty: ExpertDealsPage = {
    rows: [],
    page: 1,
    perPage,
    total: 0,
    totalPages: 1,
    stats: { total: 0, open: 0, won: 0 },
  };

  const ownerIds = ExpertDidarIds(expertDoc);
  if (!ownerIds.length) {
    return empty;
  }

  const found = new Map<string, Record<string, unknown>>();
  const expertDebug = IsDebugSectionEnabledSync("expert");
  const dealRows = expertDebug
    ? (
        await Promise.all(ownerIds.map((ownerId) => SearchDidarDealsByOwnerLive(ownerId).catch(() => [])))
      ).flat()
    : await SearchDidarDealsByOwnerSynced(ownerIds);

  for (const row of dealRows) {
    const fields = DealFields(row);
    const id = IsUsableDidarId(fields.Id ?? fields.id ?? row.Id ?? row.id);
    if (!id) {
      continue;
    }
    found.set(id.toLowerCase(), { ...fields, Id: id });
  }

  const dealIds = [...found.values()].map((fields) => String(fields.Id || ""));
  const personIds = [...new Set(
    [...found.values()]
      .map((fields) => IsUsableDidarId(fields.PersonId ?? fields.ContactId))
      .filter(Boolean)
  )];
  const companyIds = [...new Set(
    [...found.values()].map((fields) => IsUsableDidarId(fields.CompanyId)).filter(Boolean)
  )];

  const [requests, people, companies] = await Promise.all([
    PurchaseRequest.find({ didarDealId: { $in: dealIds } }).select("didarDealId _id").lean(),
    personIds.length ? DidarCustomer.find({ Id: { $in: personIds } }).select("Id DisplayName FirstName LastName").lean() : [],
    companyIds.length ? DidarCompany.find({ Id: { $in: companyIds } }).select("Id CompanyName DisplayName").lean() : [],
  ]);
  const requestByDeal = new Map(
    requests.map((row) => [String(row.didarDealId || "").toLowerCase(), String(row._id || "")])
  );
  const personById = new Map(
    people.map((row) => [String((row as { Id?: unknown }).Id || "").toLowerCase(), row as Record<string, unknown>])
  );
  const companyById = new Map(
    companies.map((row) => [String((row as { Id?: unknown }).Id || "").toLowerCase(), row as Record<string, unknown>])
  );

  const rows: ExpertDealRow[] = [];
  for (const [key, fields] of found) {
    const nestedPerson = fields.Person && typeof fields.Person === "object" ? (fields.Person as Record<string, unknown>) : {};
    const nestedCompany = fields.Company && typeof fields.Company === "object" ? (fields.Company as Record<string, unknown>) : {};
    const person = personById.get(IsUsableDidarId(fields.PersonId ?? fields.ContactId).toLowerCase()) || nestedPerson;
    const company = companyById.get(IsUsableDidarId(fields.CompanyId).toLowerCase()) || nestedCompany;
    rows.push({
      id: IsUsableDidarId(fields.Id ?? fields.id) || key,
      title: String(fields.Title || "معامله").trim() || "معامله",
      code: fields.Code == null ? "" : String(fields.Code),
      status: String(fields.Status ?? fields.DealStatus ?? "Pending"),
      stageTitle: String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim(),
      customerName: String(
        person.DisplayName || person.FirstName || fields.PersonName || fields.ContactName || fields.PersonDisplayName || ""
      ).trim(),
      companyName: String(company.CompanyName || company.DisplayName || fields.CompanyName || "").trim(),
      price: Number(fields.FinalAdjustmentPrice ?? fields.Price) || 0,
      lastUpdate: String(fields.LastUpdateTime ?? fields.LastUpdate ?? fields.RegisterTime ?? ""),
      requestId: requestByDeal.get(key) || "",
    });
  }

  rows.sort((a, b) => String(b.lastUpdate).localeCompare(String(a.lastUpdate)));

  const isWon = (item: ExpertDealRow) => /won|success|closedwon/i.test(item.status);
  const isLost = (item: ExpertDealRow) => /lost|reject|closedlost/i.test(item.status);
  const won = rows.filter(isWon).length;
  const lost = rows.filter(isLost).length;

  // Stats always describe all deals; status + text filters only narrow the list.
  const term = String(options.q || "").trim().toLowerCase();
  const filtered = rows.filter((item) => {
    if (options.status === "won" && !isWon(item)) return false;
    if (options.status === "open" && (isWon(item) || isLost(item))) return false;
    if (!term) return true;
    return [item.title, item.code, item.customerName, item.companyName].some((value) => value.toLowerCase().includes(term));
  });
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage) || 1);
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * perPage;

  return {
    rows: filtered.slice(start, start + perPage),
    page,
    perPage,
    total,
    totalPages,
    stats: {
      total: rows.length,
      open: Math.max(0, rows.length - won - lost),
      won,
    },
  };
}

export async function GetExpertDeal(dealId: string, expertDoc: unknown): Promise<ExpertDealDetail | null> {
  const ownerIds = ExpertDidarIds(expertDoc);
  if (!ownerIds.length) {
    return null;
  }

  const detail = await LoadDealWorkspace(dealId, { live: IsDebugSectionEnabledSync("expert") });
  if (!detail || !ownsDeal(detail.raw, ownerIds)) {
    return null;
  }
  return detail;
}
