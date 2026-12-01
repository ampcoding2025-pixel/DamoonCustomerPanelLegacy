import crypto from "crypto";
import { DidarUser } from "../models/didar-user";
import type { DidarRecord } from "../models/didar-user";
import type { SessionUser } from "../types/user";
import { EXPERT_ROLE } from "../types/user";
import { HashPassword, ComparePassword, NormalizeMobile, ToEnglishDigits } from "./password";
import { IsDidarActive } from "./didar-view";
import { JoinedAtFromRecord } from "./member-since";

export const EXPERT_LOCAL_KEYS = ["password", "passwordHash", "lastPanelLogin", "baleChatId", "telegram", "whatsapp", "rubika"] as const;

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

export function ExpertDidarIds(doc: unknown): string[] {
  const record = asRecord(doc);
  return [...new Set([stringField(record, "Id"), stringField(record, "UserId")].filter(Boolean))];
}

export function ExpertUsername(doc: unknown): string {
  return stringField(asRecord(doc), "UserName");
}

export function ExpertEmail(doc: unknown): string {
  const record = asRecord(doc);
  return (stringField(record, "Email") || stringField(record, "UserName")).toLowerCase();
}

export function ExpertLoginIdentifier(doc: unknown): string {
  const record = asRecord(doc);
  return (stringField(record, "Email") || stringField(record, "UserName")).toLowerCase();
}

export function ExpertIsActive(doc: unknown): boolean {
  return IsDidarActive(asRecord(doc));
}

export function NormalizeBaleChatId(value: unknown): string {
  return ToEnglishDigits(String(value ?? ""))
    .trim()
    .replace(/\s+/g, "")
    .slice(0, 64);
}

export async function FindDidarUserByPanelId(id: string) {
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

export function ExpertBaleChatId(doc: unknown): string {
  return NormalizeBaleChatId(stringField(asRecord(doc), "baleChatId"));
}

export type ExpertContacts = {
  name: string;
  telegram: string;
  whatsapp: string;
  rubika: string;
  bale: string;
};

export type ExpertContactLink = { id: "telegram" | "whatsapp" | "rubika" | "bale"; label: string; href: string };

function cleanContact(value: unknown): string {
  return String(value || "").trim().replace(/\s+/g, "").slice(0, 64);
}

export function ExpertContactsFromDoc(doc: unknown): ExpertContacts {
  const record = asRecord(doc);
  return {
    name: stringField(record, "DisplayName", "UserName") || "کارشناس فروش",
    telegram: cleanContact(stringField(record, "telegram")),
    whatsapp: ToEnglishDigits(cleanContact(stringField(record, "whatsapp"))).replace(/[^\d+]/g, ""),
    rubika: cleanContact(stringField(record, "rubika")).replace(/^@/, ""),
    bale: ExpertBaleChatId(doc),
  };
}

/** Public links a customer can open. A numeric Bale chat id stays a staff notification target and is not shown. */
export function ExpertContactLinks(contacts: ExpertContacts): ExpertContactLink[] {
  const links: ExpertContactLink[] = [];
  const telegram = contacts.telegram.replace(/^@/, "");
  if (telegram) links.push({ id: "telegram", label: "تلگرام", href: `https://t.me/${telegram.replace(/^\+/, "")}` });
  const whatsapp = contacts.whatsapp.replace(/\D/g, "");
  const international = whatsapp.startsWith("00") ? whatsapp.slice(2) : whatsapp.startsWith("0") ? `98${whatsapp.slice(1)}` : whatsapp;
  if (international) links.push({ id: "whatsapp", label: "واتساپ", href: `https://wa.me/${international}` });
  if (contacts.rubika) links.push({ id: "rubika", label: "روبیکا", href: `https://rubika.ir/${contacts.rubika}` });
  const bale = contacts.bale.replace(/^@/, "");
  if (bale && !/^-?\d+$/.test(contacts.bale)) links.push({ id: "bale", label: "بله", href: `https://ble.ir/${bale}` });
  return links;
}

export async function ExpertContactsForOwner(ownerId: string): Promise<ExpertContacts | null> {
  const id = String(ownerId || "").trim();
  const user = id
    ? (await DidarUser.findOne({ Id: id }).lean()) || (await DidarUser.findOne({ UserId: id }).lean())
    : (await DidarUser.findOne({ IsOwner: true, IsDisabled: { $ne: true } }).lean()) ||
      (await DidarUser.findOne({ IsDisabled: { $ne: true } }).lean());
  return user ? ExpertContactsFromDoc(user) : null;
}

export async function SetExpertContacts(
  didarId: string,
  input: { telegram?: string; whatsapp?: string; rubika?: string; baleChatId?: string }
): Promise<ExpertContacts> {
  const record = await FindDidarUserByPanelId(didarId);
  if (!record) {
    throw new Error("کاربر یافت نشد.");
  }
  const next: Record<string, string> = {};
  if ("telegram" in input) {
    next.telegram = cleanContact(input.telegram);
    if (next.telegram && !/^@?[A-Za-z0-9_]{3,32}$/.test(next.telegram) && !/^\+?\d{8,15}$/.test(next.telegram)) {
      throw new Error("تلگرام باید نام کاربری یا شماره تماس باشد.");
    }
  }
  if ("whatsapp" in input) {
    next.whatsapp = ToEnglishDigits(cleanContact(input.whatsapp)).replace(/[^\d+]/g, "");
    if (next.whatsapp && !/^\+?\d{8,15}$/.test(next.whatsapp)) {
      throw new Error("واتساپ باید شماره تماس باشد.");
    }
  }
  if ("rubika" in input) {
    next.rubika = cleanContact(input.rubika).replace(/^@/, "");
    if (next.rubika && !/^[A-Za-z0-9_]{3,32}$/.test(next.rubika)) {
      throw new Error("روبیکا باید نام کاربری باشد.");
    }
  }
  if ("baleChatId" in input) {
    next.baleChatId = NormalizeBaleChatId(input.baleChatId);
    if (next.baleChatId && !/^-?\d+$/.test(next.baleChatId) && !/^@[A-Za-z0-9_]{3,32}$/.test(next.baleChatId)) {
      throw new Error("شناسه بله باید عددی (chat_id) یا نام کاربری با @ باشد.");
    }
  }
  if (Object.keys(next).length) {
    await DidarUser.updateOne({ _id: record._id }, { $set: next });
  }
  return ExpertContactsFromDoc({ ...asRecord(record.toObject()), ...next, bale: next.baleChatId });
}

export async function SetExpertBaleChatId(didarId: string, value: string): Promise<string> {
  const record = await FindDidarUserByPanelId(didarId);
  if (!record) {
    throw new Error("کاربر یافت نشد.");
  }

  const baleChatId = NormalizeBaleChatId(value);
  const id = stringField(asRecord(record), "Id") || stringField(asRecord(record), "UserId");
  if (!id) {
    throw new Error("شناسه کاربر در پایگاه داده یافت نشد.");
  }

  await DidarUser.updateOne({ _id: record._id }, { $set: { baleChatId } });
  return baleChatId;
}

export async function FindExpertBaleChatIdByOwnerId(ownerId: string): Promise<string> {
  const id = String(ownerId || "").trim();
  if (!id) {
    return "";
  }

  const user =
    (await DidarUser.findOne({ Id: id }).lean()) ||
    (await DidarUser.findOne({ UserId: id }).lean());
  return ExpertBaleChatId(user);
}

export function SerializeExpert(doc: unknown): SessionUser {
  const record = asRecord(doc);
  const loginId = ExpertLoginIdentifier(record);
  const displayName =
    stringField(record, "DisplayName") || stringField(record, "Email") || stringField(record, "UserName") || "کارشناس";

  return {
    id: String(record._id || ""),
    fullName: displayName,
    username: loginId,
    mobile: stringField(record, "MobilePhone") || null,
    email: loginId.includes("@") ? loginId : ExpertEmail(record) || null,
    role: EXPERT_ROLE,
    joinedAt: JoinedAtFromRecord(record),
  };
}

export function ExpertAccessFromRecord(doc: unknown): ExpertPanelAccess | null {
  const record = asRecord(doc);
  const password = stringField(record, "password");
  if (!password) {
    return null;
  }

  return {
    email: ExpertEmail(record),
    username: ExpertLoginIdentifier(record),
    password,
    active: ExpertIsActive(record),
  };
}

export async function ExpertHasPanelAccess(id: string): Promise<boolean> {
  if (!id) {
    return false;
  }

  try {
    const record = await DidarUser.findById(id).select({ IsDisabled: 1, UserName: 1, Email: 1 }).lean();
    if (!record) {
      return false;
    }
    return ExpertIsActive(record) && Boolean(ExpertLoginIdentifier(record));
  } catch {
    return false;
  }
}

export async function VerifyExpertPassword(record: Record<string, unknown>, password: string): Promise<boolean> {
  const hash = stringField(record, "passwordHash");
  if (hash) {
    return ComparePassword(password, hash);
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
  const passwordHash = keepPassword && keepHash && keepPassword === password ? keepHash : await HashPassword(password);
  await DidarUser.updateOne({ Id: id }, { $set: { password, passwordHash } });
  return {
    email: ExpertEmail(record),
    username: ExpertLoginIdentifier(record),
    password,
    active: ExpertIsActive(record),
  };
}

export async function EnsureExpertAccess(doc: unknown): Promise<ExpertPanelAccess> {
  const record = asRecord(doc);
  const current = ExpertAccessFromRecord(record);
  if (current && stringField(record, "passwordHash")) {
    return current;
  }
  return writeExpertCredentials(record);
}

export async function EnsureExpertCredentialsForIds(ids: string[]): Promise<number> {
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

export async function ResetExpertPassword(id: string): Promise<ExpertPanelAccess | null> {
  const record = await DidarUser.findOne({ Id: id }).lean();
  if (!record) {
    return null;
  }

  const current = asRecord(record);
  const password = randomPassword();
  const passwordHash = await HashPassword(password);
  await DidarUser.updateOne({ Id: id }, { $set: { password, passwordHash } });
  return {
    email: ExpertEmail(current),
    username: ExpertLoginIdentifier(current),
    password,
    active: ExpertIsActive(current),
  };
}

export async function UpdateExpertPassword(id: string, currentPassword: string, newPassword: string): Promise<boolean> {
  const record = await DidarUser.findById(id).lean();
  if (!record) {
    return false;
  }

  const current = asRecord(record);
  if (!(await VerifyExpertPassword(current, currentPassword))) {
    return false;
  }

  const passwordHash = await HashPassword(newPassword);
  await DidarUser.updateOne({ _id: id }, { $set: { password: newPassword, passwordHash } });
  return true;
}

export async function MarkExpertLogin(id: string): Promise<void> {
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

export async function FindExpertsForLogin(raw: string): Promise<Record<string, unknown>[]> {
  const identifier = ToEnglishDigits(raw).trim();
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

  const digits = NormalizeMobile(identifier).replace(/\D/g, "");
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

export function ExpertLoginBlockedReason(record: Record<string, unknown>): string | null {
  if (!ExpertIsActive(record)) {
    return "حساب شما در دیدار غیرفعال است.";
  }
  if (!ExpertLoginIdentifier(record)) {
    return "برای ورود به پنل کارشناس باید ایمیل در دیدار ثبت شده باشد.";
  }
  return null;
}

export function ExpertMissingPassword(doc: unknown): boolean {
  const record = asRecord(doc);
  return !stringField(record, "password") && !stringField(record, "passwordHash");
}

export type { DidarRecord };
