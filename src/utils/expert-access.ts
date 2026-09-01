import crypto from "crypto";
import { DidarUser } from "../models/didar-user";
import type { DidarRecord } from "../models/didar-user";
import type { SessionUser } from "../types/user";
import { EXPERT_ROLE } from "../types/user";
import { hashPassword, comparePassword, normalizeMobile, toEnglishDigits } from "./password";
import { isDidarActive } from "./didar-view";

export const EXPERT_LOCAL_KEYS = ["password", "passwordHash", "lastPanelLogin", "baleChatId"] as const;

export type ExpertPanelAccess = {
  email: string;
  username: string;
  password: string;
  active: boolean;
};

const PASSWORD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

function asRecord(doc: unknown): Record<string, unknown> {
  return doc && typeof doc === "object" && !Array.isArray(doc) ? (doc as Record<string, unknown>) : {};
}

function stringField(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (value != null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function randomPassword(length = 10): string {
  const bytes = crypto.randomBytes(length);
  let value = "";
  for (const byte of bytes) {
    value += PASSWORD_CHARS[byte % PASSWORD_CHARS.length];
  }
  return value;
}

export function expertDidarIds(doc: unknown): string[] {
  const record = asRecord(doc);
  return [...new Set([stringField(record, "Id"), stringField(record, "UserId")].filter(Boolean))];
}

export function expertUsername(doc: unknown): string {
  return stringField(asRecord(doc), "UserName");
}

export function expertEmail(doc: unknown): string {
  const record = asRecord(doc);
  return (stringField(record, "Email") || stringField(record, "UserName")).toLowerCase();
}

export function expertLoginIdentifier(doc: unknown): string {
  const record = asRecord(doc);
  return (stringField(record, "Email") || stringField(record, "UserName")).toLowerCase();
}

export function expertIsActive(doc: unknown): boolean {
  return isDidarActive(asRecord(doc));
}

export function normalizeBaleChatId(value: unknown): string {
  return toEnglishDigits(String(value ?? ""))
    .trim()
    .replace(/\s+/g, "")
    .slice(0, 64);
}

export async function findDidarUserByPanelId(id: string) {
  const key = String(id || "").trim();
  if (!key) {
    return null;
  }

  const exact =
    (await DidarUser.findOne({ Id: key })) ||
    (await DidarUser.findOne({ UserId: key }));
  if (exact) {
    return exact;
  }

  const rx = new RegExp(`^${escapeRegex(key)}$`, "i");
  return (await DidarUser.findOne({ Id: rx })) || (await DidarUser.findOne({ UserId: rx }));
}

export function expertBaleChatId(doc: unknown): string {
  return normalizeBaleChatId(stringField(asRecord(doc), "baleChatId"));
}

export async function setExpertBaleChatId(didarId: string, value: string): Promise<string> {
  const record = await findDidarUserByPanelId(didarId);
  if (!record) {
    throw new Error("کاربر پیدا نشد.");
  }

  const baleChatId = normalizeBaleChatId(value);
  const id = stringField(asRecord(record), "Id") || stringField(asRecord(record), "UserId");
  if (!id) {
    throw new Error("شناسه کاربر در دیتابیس پیدا نشد.");
  }

  await DidarUser.updateOne({ _id: record._id }, { $set: { baleChatId } });
  return baleChatId;
}

export async function findExpertBaleChatIdByOwnerId(ownerId: string): Promise<string> {
  const id = String(ownerId || "").trim();
  if (!id) {
    return "";
  }

  const user =
    (await DidarUser.findOne({ Id: id }).lean()) ||
    (await DidarUser.findOne({ UserId: id }).lean());
  return expertBaleChatId(user);
}

export function serializeExpert(doc: unknown): SessionUser {
  const record = asRecord(doc);
  const loginId = expertLoginIdentifier(record);
  const displayName =
    stringField(record, "DisplayName") || stringField(record, "Email") || stringField(record, "UserName") || "کارشناس";

  return {
    id: String(record._id || ""),
    fullName: displayName,
    username: loginId,
    mobile: stringField(record, "MobilePhone") || null,
    email: loginId.includes("@") ? loginId : expertEmail(record) || null,
    role: EXPERT_ROLE,
  };
}

export function expertAccessFromRecord(doc: unknown): ExpertPanelAccess | null {
  const record = asRecord(doc);
  const password = stringField(record, "password");
  if (!password) {
    return null;
  }

  return {
    email: expertEmail(record),
    username: expertLoginIdentifier(record),
    password,
    active: expertIsActive(record),
  };
}

export async function expertHasPanelAccess(id: string): Promise<boolean> {
  if (!id) {
    return false;
  }

  try {
    const record = await DidarUser.findById(id).select({ IsDisabled: 1, UserName: 1, Email: 1 }).lean();
    if (!record) {
      return false;
    }
    return expertIsActive(record) && Boolean(expertLoginIdentifier(record));
  } catch {
    return false;
  }
}

export async function verifyExpertPassword(record: Record<string, unknown>, password: string): Promise<boolean> {
  const hash = stringField(record, "passwordHash");
  if (hash) {
    return comparePassword(password, hash);
  }
  const stored = stringField(record, "password");
  return Boolean(stored) && stored === password;
}

async function writeExpertCredentials(record: Record<string, unknown>): Promise<ExpertPanelAccess> {
  const id = stringField(record, "Id");
  if (!id) {
    throw new Error("کاربر شناسه ندارد.");
  }

  const keepPassword = stringField(record, "password");
  const keepHash = stringField(record, "passwordHash");
  const password = keepPassword && keepHash ? keepPassword : keepPassword || randomPassword();
  const passwordHash = keepPassword && keepHash && keepPassword === password ? keepHash : await hashPassword(password);
  await DidarUser.updateOne({ Id: id }, { $set: { password, passwordHash } });
  return {
    email: expertEmail(record),
    username: expertLoginIdentifier(record),
    password,
    active: expertIsActive(record),
  };
}

export async function ensureExpertAccess(doc: unknown): Promise<ExpertPanelAccess> {
  const record = asRecord(doc);
  const current = expertAccessFromRecord(record);
  if (current && stringField(record, "passwordHash")) {
    return current;
  }
  return writeExpertCredentials(record);
}

export async function ensureExpertCredentialsForIds(ids: string[]): Promise<number> {
  const uniqueIds = [...new Set(ids.map((id) => String(id || "").trim()).filter(Boolean))];
  if (!uniqueIds.length) {
    return 0;
  }

  const missing = await DidarUser.find({
    Id: { $in: uniqueIds },
    $or: [
      { password: { $exists: false } },
      { password: "" },
      { password: null },
      { passwordHash: { $exists: false } },
      { passwordHash: "" },
      { passwordHash: null },
    ],
  }).lean();

  let count = 0;
  for (const record of missing) {
    await writeExpertCredentials(asRecord(record));
    count += 1;
  }
  return count;
}

export async function resetExpertPassword(id: string): Promise<ExpertPanelAccess | null> {
  const record = await DidarUser.findOne({ Id: id }).lean();
  if (!record) {
    return null;
  }

  const current = asRecord(record);
  const password = randomPassword();
  const passwordHash = await hashPassword(password);
  await DidarUser.updateOne({ Id: id }, { $set: { password, passwordHash } });
  return {
    email: expertEmail(current),
    username: expertLoginIdentifier(current),
    password,
    active: expertIsActive(current),
  };
}

export async function updateExpertPassword(id: string, currentPassword: string, newPassword: string): Promise<boolean> {
  const record = await DidarUser.findById(id).lean();
  if (!record) {
    return false;
  }

  const current = asRecord(record);
  if (!(await verifyExpertPassword(current, currentPassword))) {
    return false;
  }

  const passwordHash = await hashPassword(newPassword);
  await DidarUser.updateOne({ _id: id }, { $set: { password: newPassword, passwordHash } });
  return true;
}

export async function markExpertLogin(id: string): Promise<void> {
  if (!id) {
    return;
  }
  await DidarUser.updateOne({ _id: id }, { $set: { lastPanelLogin: new Date() } });
}

function pushUnique(list: Record<string, unknown>[], record: Record<string, unknown> | null | undefined): void {
  if (!record) {
    return;
  }
  const id = stringField(record, "Id") || String(record._id || "");
  if (!id || list.some((item) => stringField(item, "Id") === id || String(item._id || "") === String(record._id || ""))) {
    return;
  }
  list.push(record);
}

export async function findExpertsForLogin(raw: string): Promise<Record<string, unknown>[]> {
  const identifier = toEnglishDigits(raw).trim();
  if (!identifier) {
    return [];
  }

  const matches: Record<string, unknown>[] = [];
  const lowered = identifier.toLowerCase();
  const loginPattern = new RegExp(`^${escapeRegex(lowered)}$`, "i");

  const byLogin = await DidarUser.find({
    $or: [{ Email: loginPattern }, { UserName: loginPattern }],
  })
    .limit(8)
    .lean();
  for (const item of byLogin) {
    pushUnique(matches, asRecord(item));
  }

  const digits = normalizeMobile(identifier).replace(/\D/g, "");
  if (digits.length >= 10) {
    const byMobile = await DidarUser.find({
      $or: [{ MobilePhone: { $regex: digits.slice(-10) } }, { WorkPhone: { $regex: digits.slice(-10) } }],
    })
      .limit(8)
      .lean();
    for (const item of byMobile) {
      pushUnique(matches, asRecord(item));
    }
  }

  return matches;
}

export function expertLoginBlockedReason(record: Record<string, unknown>): string | null {
  if (!expertIsActive(record)) {
    return "حساب شما در دیدار غیرفعال است.";
  }
  if (!expertLoginIdentifier(record)) {
    return "برای ورود به پنل کارشناس باید ایمیل در دیدار ثبت شده باشد.";
  }
  return null;
}

export function expertMissingPassword(doc: unknown): boolean {
  const record = asRecord(doc);
  return !stringField(record, "password") && !stringField(record, "passwordHash");
}

export type { DidarRecord };
