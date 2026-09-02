import { DidarDeal } from "../models/didar-deal";
import { PurchaseRequest } from "../models/purchase-request";
import { IsUsableDidarId, NormalizeDidarDealStatus } from "./didar";

/** Local status when the linked Didar deal no longer exists (row kept for audit). */
export const PURCHASE_STATUS_DELETED = "Deleted";

const DELETED_STAGE = "حذف شده";

export function IsVisiblePurchaseStatus(status: unknown): boolean {
  return String(status || "").trim() !== PURCHASE_STATUS_DELETED;
}

type SyncStats = {
  updated: number;
  deleted: number;
  unchanged: number;
};

/** After a Didar deal sync, align local purchase requests without deleting rows. */
export async function SyncPurchaseRequestsAfterDealSync(syncedDealIds: ReadonlySet<string>): Promise<SyncStats> {
  const stats: SyncStats = { updated: 0, deleted: 0, unchanged: 0 };
  const rows = await PurchaseRequest.find({
    didarDealId: { $nin: ["", null] },
  })
    .select("_id didarDealId status pipelineStageTitle")
    .lean();

  const activeDealIds = [
    ...new Set(
      rows
        .map((row) => IsUsableDidarId(row.didarDealId))
        .filter((dealId) => dealId && syncedDealIds.has(dealId.toLowerCase()))
    ),
  ];
  const deals = activeDealIds.length
    ? await DidarDeal.find({ Id: { $in: activeDealIds } })
        .select("Id Status DealStatus status PipelineStageTitle StageTitle")
        .lean()
    : [];
  const dealById = new Map(deals.map((deal) => [String(deal.Id || "").toLowerCase(), deal]));

  for (const row of rows) {
    const dealId = IsUsableDidarId(row.didarDealId);
    if (!dealId) {
      continue;
    }

    const key = dealId.toLowerCase();
    if (!syncedDealIds.has(key)) {
      if (row.status === PURCHASE_STATUS_DELETED) {
        stats.unchanged += 1;
        continue;
      }
      await PurchaseRequest.updateOne(
        { _id: row._id },
        {
          $set: {
            status: PURCHASE_STATUS_DELETED,
            pipelineStageTitle: DELETED_STAGE,
            statusSyncedAt: new Date(),
          },
        }
      );
      stats.deleted += 1;
      continue;
    }

    const deal = dealById.get(key);
    if (!deal) {
      stats.unchanged += 1;
      continue;
    }

    const fields = deal as Record<string, unknown>;
    const status = NormalizeDidarDealStatus(fields.Status ?? fields.DealStatus ?? fields.status) || String(row.status || "Pending");
    const stage =
      String(fields.PipelineStageTitle ?? fields.StageTitle ?? "").trim() || String(row.pipelineStageTitle || "");

    const changed =
      row.status !== status ||
      String(row.pipelineStageTitle || "") !== stage ||
      row.status === PURCHASE_STATUS_DELETED;

    if (!changed) {
      stats.unchanged += 1;
      continue;
    }

    await PurchaseRequest.updateOne(
      { _id: row._id },
      { $set: { status, pipelineStageTitle: stage, statusSyncedAt: new Date() } }
    );
    stats.updated += 1;
  }

  return stats;
}
