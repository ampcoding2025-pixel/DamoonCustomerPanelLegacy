import mongoose from "mongoose";
import { HttpError } from "./http-error";
import {
  Notification,
  NotificationRead,
  NOTIFICATION_AUDIENCES,
  type NotificationAudience,
  type NotificationKind,
} from "../models/notification";
import { ROLES } from "../models/member";
import { CUSTOMER_ROLE, EXPERT_ROLE, type Role, type SessionUser } from "../types/user";
import { EmitNotification } from "./notify-bus";

const LIST_LIMIT = 80;

export interface PublicNotification {
  id: string;
  title: string;
  body: string;
  audience: NotificationAudience;
  kind: NotificationKind;
  createdByName: string;
  createdAt: string;
  read: boolean;
}

export const AUDIENCE_LABELS: Record<NotificationAudience, string> = {
  all: "همه کاربران",
  customers: "مشتریان",
  members: "اعضا",
  developers: "توسعه‌دهندگان",
  experts: "کارشناسان",
};

export function IsNotificationAudience(value: unknown): value is NotificationAudience {
  return NOTIFICATION_AUDIENCES.includes(String(value) as NotificationAudience);
}

export function RoleCanSee(role: Role, audience: NotificationAudience): boolean {
  if (role === ROLES.DEVELOPER) {
    return true;
  }

  if (audience === "all") {
    return true;
  }

  if (audience === "customers") {
    return role === CUSTOMER_ROLE;
  }

  if (audience === "members") {
    return role === ROLES.MEMBER;
  }

  if (audience === "experts") {
    return role === EXPERT_ROLE;
  }

  return false;
}

function audienceFilter(role: Role): Record<string, unknown> {
  if (role === ROLES.DEVELOPER) {
    return {};
  }

  if (role === CUSTOMER_ROLE) {
    return { audience: { $in: ["all", "customers"] } };
  }

  if (role === EXPERT_ROLE) {
    return { audience: { $in: ["all", "experts"] } };
  }

  return { audience: { $in: ["all", "members"] } };
}

function toPublic(
  doc: { _id: unknown; title: string; body: string; audience: string; kind: string; createdByName?: string; createdAt?: Date },
  readIds: Set<string>
): PublicNotification {
  const id = String(doc._id);
  return {
    id,
    title: doc.title,
    body: doc.body,
    audience: doc.audience as NotificationAudience,
    kind: (doc.kind || "announcement") as NotificationKind,
    createdByName: doc.createdByName || "",
    createdAt: (doc.createdAt || new Date()).toISOString(),
    read: readIds.has(id),
  };
}

async function readIdSet(userId: string, notificationIds: string[]): Promise<Set<string>> {
  if (!notificationIds.length) {
    return new Set();
  }

  const rows = await NotificationRead.find({ userId, notificationId: { $in: notificationIds } })
    .select("notificationId")
    .lean();

  return new Set(rows.map((row) => String(row.notificationId)));
}

export async function ListNotifications(user: SessionUser): Promise<PublicNotification[]> {
  const rows = await Notification.find(audienceFilter(user.role)).sort({ createdAt: -1 }).limit(LIST_LIMIT).lean();
  const ids = rows.map((row) => String(row._id));
  const reads = await readIdSet(user.id, ids);
  return rows.map((row) => toPublic(row, reads));
}

export async function UnreadNotificationCount(user: SessionUser): Promise<number> {
  const visible = await Notification.find(audienceFilter(user.role)).select("_id").lean();
  if (!visible.length) {
    return 0;
  }

  const ids = visible.map((row) => String(row._id));
  const readCount = await NotificationRead.countDocuments({ userId: user.id, notificationId: { $in: ids } });
  return Math.max(0, ids.length - readCount);
}

export async function CreateNotification(input: {
  title: string;
  body: string;
  audience: NotificationAudience;
  kind?: NotificationKind;
  createdById?: string;
  createdByName?: string;
}): Promise<PublicNotification> {
  const title = String(input.title || "").trim().slice(0, 120);
  const body = String(input.body || "").trim().slice(0, 800);

  if (title.length < 2) {
    throw new HttpError("عنوان اعلان خیلی کوتاه است.", 400);
  }

  if (body.length < 2) {
    throw new HttpError("متن اعلان خیلی کوتاه است.", 400);
  }

  const doc = await Notification.create({
    title,
    body,
    audience: input.audience,
    kind: input.kind || "announcement",
    createdById: input.createdById || "",
    createdByName: input.createdByName || "",
  });

  const payload = toPublic(doc, new Set());
  payload.read = false;
  EmitNotification(payload);
  return payload;
}

export async function MarkNotificationRead(user: SessionUser, notificationId: string): Promise<PublicNotification | null> {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new HttpError("اعلان پیدا نشد.", 404);
  }

  const doc = await Notification.findById(notificationId).lean();
  if (!doc || !RoleCanSee(user.role, doc.audience as NotificationAudience)) {
    throw new HttpError("اعلان پیدا نشد.", 404);
  }

  await NotificationRead.updateOne(
    { notificationId, userId: user.id },
    { $setOnInsert: { notificationId, userId: user.id, readAt: new Date() } },
    { upsert: true }
  );

  return toPublic(doc, new Set([notificationId]));
}

export async function MarkAllNotificationsRead(user: SessionUser): Promise<number> {
  const rows = await Notification.find(audienceFilter(user.role)).select("_id").lean();
  if (!rows.length) {
    return 0;
  }

  const ops = rows.map((row) => {
    const notificationId = String(row._id);
    return {
      updateOne: {
        filter: { notificationId, userId: user.id },
        update: { $setOnInsert: { notificationId, userId: user.id, readAt: new Date() } },
        upsert: true,
      },
    };
  });

  const result = await NotificationRead.bulkWrite(ops, { ordered: false });
  return Number(result.upsertedCount || 0);
}
