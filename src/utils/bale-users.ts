import { BaleUser } from "../models/bale-user";
import { BaleMessage } from "../models/bale-message";
import { NormalizeMobile, ToEnglishDigits } from "./password";

export type BaleUserOnboardingStep = "phone" | "firstName" | "lastName" | "done";

export interface BaleUserView {
  id: string;
  baleUserId: string;
  chatId: string;
  username: string;
  displayName: string;
  profileFirstName: string;
  profileLastName: string;
  phoneNumber: string;
  firstName: string;
  lastName: string;
  onboardingStep: BaleUserOnboardingStep;
  onboardingLabel: string;
  messageCount: number;
  lastMessageAt: Date | null;
  createdAt: Date;
}

export interface BaleUserQuery {
  q?: string;
  phone?: string;
  chatId?: string;
  step?: "" | BaleUserOnboardingStep;
  page?: number;
  limit?: number;
}

export interface BaleUsersPage {
  users: BaleUserView[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

export type BaleUserSyncResult = {
  merged: number;
  created: number;
  updated: number;
  total: number;
};

export interface BaleIncomingContact {
  phone_number?: string;
  first_name?: string;
  last_name?: string;
  user_id?: number;
}

export interface BaleIncomingProfile {
  baleUserId: string;
  chatId: string;
  username?: string;
  profileFirstName?: string;
  profileLastName?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function NormalizeBalePhone(value: unknown): string {
  let phone = NormalizeMobile(value).replace(/[^\d+]/g, "");
  if (!phone) {
    return "";
  }

  if (phone.startsWith("00")) {
    phone = `+${phone.slice(2)}`;
  }

  if (phone.startsWith("0") && !phone.startsWith("00")) {
    phone = `+98${phone.slice(1)}`;
  }

  if (/^98\d{10}$/.test(phone)) {
    phone = `+${phone}`;
  }

  return phone.slice(0, 24);
}

export function BaleUserDisplayName(row: {
  firstName?: string;
  lastName?: string;
  profileFirstName?: string;
  profileLastName?: string;
  username?: string;
  baleUserId?: string;
  phoneNumber?: string;
}): string {
  const registered = [row.firstName, row.lastName].filter(Boolean).join(" ").trim();
  if (registered) {
    return registered;
  }

  const profile = [row.profileFirstName, row.profileLastName].filter(Boolean).join(" ").trim();
  if (profile) {
    return profile;
  }

  if (row.username) {
    return row.username.startsWith("@") ? row.username : `@${row.username}`;
  }

  if (row.phoneNumber) {
    return row.phoneNumber;
  }

  return String(row.baleUserId || "کاربر بله");
}

export function BaleUserOnboardingLabel(step: string): string {
  switch (step) {
    case "phone":
      return "در انتظار شماره تماس";
    case "firstName":
      return "در انتظار نام";
    case "lastName":
      return "در انتظار نام خانوادگی";
    case "done":
      return "تکمیل‌شده";
    default:
      return "نامشخص";
  }
}

function serializeBaleUser(row: {
  _id: unknown;
  baleUserId?: string;
  chatId?: string;
  username?: string;
  profileFirstName?: string;
  profileLastName?: string;
  phoneNumber?: string;
  firstName?: string;
  lastName?: string;
  onboardingStep?: string;
  messageCount?: number;
  lastMessageAt?: Date | null;
  createdAt?: Date;
}): BaleUserView {
  const onboardingStep = (row.onboardingStep || "phone") as BaleUserOnboardingStep;
  return {
    id: String(row._id),
    baleUserId: String(row.baleUserId || ""),
    chatId: String(row.chatId || ""),
    username: String(row.username || ""),
    displayName: BaleUserDisplayName(row),
    profileFirstName: String(row.profileFirstName || ""),
    profileLastName: String(row.profileLastName || ""),
    phoneNumber: String(row.phoneNumber || ""),
    firstName: String(row.firstName || ""),
    lastName: String(row.lastName || ""),
    onboardingStep,
    onboardingLabel: BaleUserOnboardingLabel(onboardingStep),
    messageCount: Math.max(0, Number(row.messageCount) || 0),
    lastMessageAt: row.lastMessageAt || null,
    createdAt: row.createdAt || new Date(),
  };
}

export function ParseBaleUserQuery(input: Record<string, unknown>): BaleUserQuery & { page: number; limit: number } {
  const page = Math.max(1, Math.floor(Number(input.page) || 1));
  const limit = Math.min(50, Math.max(5, Math.floor(Number(input.limit) || 10)));
  const q = String(input.q || "").trim().slice(0, 120);
  const phone = NormalizeBalePhone(input.phone).slice(0, 24);
  const chatId = String(input.chatId || "").trim().slice(0, 64);
  const stepRaw = String(input.step || "").trim();
  const step =
    stepRaw === "phone" || stepRaw === "firstName" || stepRaw === "lastName" || stepRaw === "done" ? stepRaw : "";

  return { q, phone, chatId, step, page, limit };
}

function buildBaleUserFilter(query: BaleUserQuery): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (query.step) {
    filter.onboardingStep = query.step;
  }

  if (query.chatId) {
    filter.chatId = query.chatId;
  }

  if (query.phone) {
    filter.phoneNumber = new RegExp(escapeRegex(query.phone));
  }

  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [
      { firstName: rx },
      { lastName: rx },
      { profileFirstName: rx },
      { profileLastName: rx },
      { username: rx },
      { phoneNumber: rx },
      { baleUserId: rx },
      { chatId: rx },
    ];
  }

  return filter;
}

export async function ListBaleUsersPaged(query: BaleUserQuery = {}): Promise<BaleUsersPage> {
  const parsed = ParseBaleUserQuery({
    q: query.q,
    phone: query.phone,
    chatId: query.chatId,
    step: query.step,
    page: query.page,
    limit: query.limit,
  });
  const filter = buildBaleUserFilter(parsed);
  const skip = (parsed.page - 1) * parsed.limit;

  const [total, rows] = await Promise.all([
    BaleUser.countDocuments(filter),
    BaleUser.find(filter).sort({ lastMessageAt: -1, createdAt: -1 }).skip(skip).limit(parsed.limit).lean(),
  ]);

  return {
    users: rows.map((row) => serializeBaleUser(row)),
    total,
    page: parsed.page,
    limit: parsed.limit,
    pageCount: Math.max(1, Math.ceil(total / parsed.limit) || 1),
  };
}

export async function FindBaleUserByChatId(chatId: string): Promise<BaleUserView | null> {
  const key = String(chatId || "").trim();
  if (!key) {
    return null;
  }
  const row = await BaleUser.findOne({ chatId: key }).lean();
  return row ? serializeBaleUser(row) : null;
}

export async function FindBaleUsersByChatIds(chatIds: string[]): Promise<Map<string, BaleUserView>> {
  const keys = [...new Set(chatIds.map((value) => String(value || "").trim()).filter(Boolean))];
  const map = new Map<string, BaleUserView>();
  if (!keys.length) {
    return map;
  }

  const rows = await BaleUser.find({ chatId: { $in: keys } }).lean();
  for (const row of rows) {
    const view = serializeBaleUser(row);
    const current = map.get(view.chatId);
    if (!current || baleUserCompleteness(view) > baleUserCompleteness(current)) {
      map.set(view.chatId, view);
    }
  }
  return map;
}

const ONBOARDING_RANK: Record<BaleUserOnboardingStep, number> = {
  phone: 1,
  firstName: 2,
  lastName: 3,
  done: 4,
};

function baleUserCompleteness(user: BaleUserView): number {
  let score = ONBOARDING_RANK[user.onboardingStep] || 0;
  if (user.phoneNumber) {
    score += 10;
  }
  if (user.firstName) {
    score += 2;
  }
  if (user.lastName) {
    score += 2;
  }
  score += Math.min(5, user.messageCount || 0);
  return score;
}

type BaleUserRow = {
  _id?: unknown;
  baleUserId?: string;
  chatId?: string;
  username?: string;
  profileFirstName?: string;
  profileLastName?: string;
  phoneNumber?: string;
  firstName?: string;
  lastName?: string;
  onboardingStep?: string;
  phonePromptSentAt?: Date | null;
  messageCount?: number;
  lastMessageAt?: Date | null;
  createdAt?: Date;
};

function pickNonEmptyField(docs: BaleUserRow[], key: keyof BaleUserRow): string {
  for (const doc of docs) {
    const value = String(doc[key] || "").trim();
    if (value) {
      return value;
    }
  }
  return "";
}

function pickLatestDate(docs: BaleUserRow[], key: "lastMessageAt" | "phonePromptSentAt" | "createdAt"): Date | null {
  let latest: Date | null = null;
  for (const doc of docs) {
    const raw = doc[key];
    if (!raw) {
      continue;
    }
    const date = raw instanceof Date ? raw : new Date(raw);
    if (!Number.isNaN(date.getTime()) && (!latest || date > latest)) {
      latest = date;
    }
  }
  return latest;
}

function pickBestOnboardingStep(docs: BaleUserRow[]): BaleUserOnboardingStep {
  let best: BaleUserOnboardingStep = "phone";
  let bestRank = 0;
  for (const doc of docs) {
    const step = (doc.onboardingStep || "phone") as BaleUserOnboardingStep;
    const rank = ONBOARDING_RANK[step] || 0;
    if (rank > bestRank) {
      best = step;
      bestRank = rank;
    }
  }
  return best;
}

function mergeBaleUserRows(docs: BaleUserRow[]): BaleUserRow {
  const sorted = [...docs].sort(
    (a, b) =>
      baleUserCompleteness(serializeBaleUser({ ...a, _id: a._id ?? "" })) -
      baleUserCompleteness(serializeBaleUser({ ...b, _id: b._id ?? "" }))
  );
  const primary = sorted[0] || {};
  const chatId = pickNonEmptyField(sorted, "chatId") || String(primary.chatId || "");
  let messageCount = 0;
  for (const doc of sorted) {
    messageCount += Math.max(0, Number(doc.messageCount) || 0);
  }

  return {
    chatId,
    baleUserId: pickNonEmptyField(sorted, "baleUserId") || chatId,
    username: pickNonEmptyField(sorted, "username"),
    profileFirstName: pickNonEmptyField(sorted, "profileFirstName"),
    profileLastName: pickNonEmptyField(sorted, "profileLastName"),
    phoneNumber: pickNonEmptyField(sorted, "phoneNumber"),
    firstName: pickNonEmptyField(sorted, "firstName"),
    lastName: pickNonEmptyField(sorted, "lastName"),
    onboardingStep: pickBestOnboardingStep(sorted),
    phonePromptSentAt: pickLatestDate(sorted, "phonePromptSentAt"),
    messageCount,
    lastMessageAt: pickLatestDate(sorted, "lastMessageAt"),
    createdAt: pickLatestDate(sorted, "createdAt") || undefined,
  };
}

function parseProfileFromSenderName(senderName: string, chatTitle: string): { profileFirstName: string; profileLastName: string } {
  const raw = String(senderName || chatTitle || "").trim();
  if (!raw || raw.startsWith("@") || /^\d+$/.test(raw)) {
    return { profileFirstName: "", profileLastName: "" };
  }
  const parts = raw.split(/\s+/).filter(Boolean);
  if (!parts.length) {
    return { profileFirstName: "", profileLastName: "" };
  }
  if (parts.length === 1) {
    return { profileFirstName: parts[0], profileLastName: "" };
  }
  return { profileFirstName: parts[0], profileLastName: parts.slice(1).join(" ") };
}

async function mergeDuplicateBaleUsersByChatId(): Promise<number> {
  const groups = await BaleUser.aggregate<{ _id: string; docs: BaleUserRow[]; count: number }>([
    { $match: { chatId: { $ne: "" } } },
    { $sort: { lastMessageAt: -1, updatedAt: -1, createdAt: -1 } },
    {
      $group: {
        _id: "$chatId",
        docs: { $push: "$$ROOT" },
        count: { $sum: 1 },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]);

  let merged = 0;
  for (const group of groups) {
    const docs = Array.isArray(group.docs) ? group.docs : [];
    if (docs.length < 2) {
      continue;
    }
    const mergedDoc = mergeBaleUserRows(docs);
    const keeper = docs[0];
    const keeperId = keeper?._id;
    if (!keeperId) {
      continue;
    }
    await BaleUser.updateOne({ _id: keeperId }, { $set: mergedDoc });
    const removeIds = docs.slice(1).map((doc) => doc._id).filter(Boolean);
    if (removeIds.length) {
      await BaleUser.deleteMany({ _id: { $in: removeIds } });
      merged += removeIds.length;
    }
  }
  return merged;
}

export async function SyncBaleUsersFromMessages(): Promise<BaleUserSyncResult> {
  const merged = await mergeDuplicateBaleUsersByChatId();

  const stats = await BaleMessage.aggregate<{
    _id: string;
    messageCount: number;
    lastMessageAt: Date;
    senderName: string;
    chatTitle: string;
  }>([
    { $match: { direction: "in", chatId: { $ne: "" } } },
    {
      $group: {
        _id: "$chatId",
        messageCount: { $sum: 1 },
        lastMessageAt: { $max: "$createdAt" },
        senderName: { $last: "$senderName" },
        chatTitle: { $last: "$chatTitle" },
      },
    },
  ]);

  let created = 0;
  let updated = 0;

  for (const row of stats) {
    const chatId = String(row._id || "").trim();
    if (!chatId) {
      continue;
    }

    const profile = parseProfileFromSenderName(String(row.senderName || ""), String(row.chatTitle || ""));
    const existing = await BaleUser.findOne({ chatId }).lean();
    const payload: Record<string, unknown> = {
      baleUserId: String(existing?.baleUserId || chatId),
      chatId,
      messageCount: Math.max(Number(row.messageCount) || 0, Number(existing?.messageCount) || 0),
      lastMessageAt: row.lastMessageAt || existing?.lastMessageAt || null,
    };

    if (!existing?.profileFirstName && profile.profileFirstName) {
      payload.profileFirstName = profile.profileFirstName;
    }
    if (!existing?.profileLastName && profile.profileLastName) {
      payload.profileLastName = profile.profileLastName;
    }

    if (existing) {
      await BaleUser.updateOne({ chatId }, { $set: payload });
      updated += 1;
    } else {
      await BaleUser.create({
        ...payload,
        username: "",
        phoneNumber: "",
        firstName: "",
        lastName: "",
        onboardingStep: "phone",
      });
      created += 1;
    }
  }

  const total = await BaleUser.countDocuments();
  return { merged, created, updated, total };
}

export async function UpsertBaleUserFromIncoming(profile: BaleIncomingProfile): Promise<BaleUserView> {
  const baleUserId = String(profile.baleUserId || "").trim();
  const chatId = String(profile.chatId || "").trim();
  if (!baleUserId || !chatId) {
    throw new Error("Bale user profile is incomplete.");
  }

  const row = await BaleUser.findOneAndUpdate(
    { chatId },
    {
      $set: {
        baleUserId,
        username: String(profile.username || "").trim(),
        profileFirstName: String(profile.profileFirstName || "").trim(),
        profileLastName: String(profile.profileLastName || "").trim(),
      },
      $setOnInsert: {
        onboardingStep: "phone",
        messageCount: 0,
      },
    },
    { upsert: true, new: true }
  ).lean();

  return serializeBaleUser(row);
}

export async function RecordBaleUserMessage(chatId: string): Promise<BaleUserView | null> {
  const key = String(chatId || "").trim();
  if (!key) {
    return null;
  }

  const row = await BaleUser.findOneAndUpdate(
    { chatId: key },
    {
      $inc: { messageCount: 1 },
      $set: { lastMessageAt: new Date() },
    },
    { new: true }
  ).lean();

  return row ? serializeBaleUser(row) : null;
}

export async function MarkBalePhonePromptSent(chatId: string): Promise<void> {
  const key = String(chatId || "").trim();
  if (!key) {
    return;
  }
  await BaleUser.updateOne({ chatId: key }, { $set: { phonePromptSentAt: new Date() } });
}

export async function HasBalePhonePromptBeenSent(chatId: string): Promise<boolean> {
  const key = String(chatId || "").trim();
  if (!key) {
    return false;
  }
  const row = await BaleUser.findOne({ chatId: key }).select("phonePromptSentAt").lean();
  return Boolean(row?.phonePromptSentAt);
}

export async function ApplyBaleContactToUser(
  chatId: string,
  contact: BaleIncomingContact
): Promise<{ user: BaleUserView; completed: boolean }> {
  const key = String(chatId || "").trim();
  if (!key) {
    throw new Error("Chat id is missing.");
  }
  const phoneNumber = NormalizeBalePhone(contact.phone_number);
  if (!phoneNumber) {
    throw new Error("Phone number is missing.");
  }

  const contactFirst = String(contact.first_name || "").trim().slice(0, 80);
  const contactLast = String(contact.last_name || "").trim().slice(0, 80);

  const update: Record<string, unknown> = {
    phoneNumber,
    phonePromptSentAt: null,
  };

  if (contactFirst) {
    update.firstName = contactFirst;
  }
  if (contactLast) {
    update.lastName = contactLast;
  }

  if (contactFirst && contactLast) {
    update.onboardingStep = "done";
  } else if (contactFirst) {
    update.onboardingStep = "lastName";
  } else {
    update.onboardingStep = "firstName";
  }

  const row = await BaleUser.findOneAndUpdate({ chatId: key }, { $set: update }, { new: true }).lean();
  if (!row) {
    throw new Error("Bale user not found.");
  }

  const user = serializeBaleUser(row);
  return { user, completed: user.onboardingStep === "done" };
}

export async function ApplyBaleNameAnswer(
  chatId: string,
  step: "firstName" | "lastName",
  answer: string
): Promise<{ user: BaleUserView; completed: boolean }> {
  const key = String(chatId || "").trim();
  if (!key) {
    throw new Error("Chat id is missing.");
  }
  const value = String(answer || "").trim().slice(0, 80);
  if (!value) {
    throw new Error("Name is empty.");
  }

  const update: Record<string, unknown> =
    step === "firstName"
      ? { firstName: value, onboardingStep: "lastName" }
      : { lastName: value, onboardingStep: "done" };

  const row = await BaleUser.findOneAndUpdate({ chatId: key }, { $set: update }, { new: true }).lean();
  if (!row) {
    throw new Error("Bale user not found.");
  }

  const user = serializeBaleUser(row);
  return { user, completed: user.onboardingStep === "done" };
}

export function FormatIncomingBaleMessageText(input: { text?: string; contact?: BaleIncomingContact | null }): string {
  const text = String(input.text || "").trim();
  if (text) {
    return text;
  }

  const contact = input.contact;
  if (!contact) {
    return "";
  }

  const phone = NormalizeBalePhone(contact.phone_number) || String(contact.phone_number || "").trim();
  const name = [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim();
  if (phone && name) {
    return `[ارسال مخاطب] ${name} · ${phone}`;
  }
  if (phone) {
    return `[ارسال مخاطب] ${phone}`;
  }
  return "[ارسال مخاطب]";
}

export function IsLikelyPhoneText(value: string): boolean {
  const digits = ToEnglishDigits(value).replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 14;
}
