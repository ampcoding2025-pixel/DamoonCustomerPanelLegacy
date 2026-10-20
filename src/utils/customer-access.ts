import crypto from "crypto";
import { Member } from "../models/member";
import { DidarCustomer } from "../models/didar-customer";
import type { DidarRecord } from "../models/didar-user";
import type { SessionUser } from "../types/user";
import { CUSTOMER_ROLE } from "../types/user";
import { JoinedAtFromRecord } from "./member-since";
import { HashPassword, ComparePassword, NormalizeMobile, ToEnglishDigits } from "./password";
import { IsDidarTrue, type CustomerPanelAccess } from "./didar-view";

export const CUSTOMER_LOCAL_KEYS = [
  "username",
  "password",
  "passwordHash",
  "CanAccessToPanel",
  "lastPanelLogin",
  "accountProfile",
] as const;

export type { CustomerPanelAccess };

const PASSWORD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const USERNAME_MAX = 24;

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

function customerIdPrefix(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toLowerCase();
}

function profileMap(record: Record<string, unknown>): Record<string, unknown> {
  const profile = record.accountProfile;
  return profile && typeof profile === "object" && !Array.isArray(profile) ? (profile as Record<string, unknown>) : {};
}

function customerLoginEmail(record: Record<string, unknown>): string {
  const email = (stringField(profileMap(record), "email") || stringField(record, "Email")).toLowerCase();
  return email.includes("@") ? email : "";
}

function panelAccessFrom(record: Record<string, unknown>, loginId: string, password: string, canAccess?: boolean): CustomerPanelAccess {
  return {
    username: loginId,
    password,
    CanAccessToPanel: canAccess ?? IsDidarTrue(record.CanAccessToPanel),
    idPrefix: customerIdPrefix(stringField(record, "Id")),
    mobile: stringField(profileMap(record), "mobile") || stringField(record, "MobilePhone"),
  };
}

export function CustomerAccessFromRecord(doc: unknown): CustomerPanelAccess | null {
  const record = asRecord(doc);
  const loginId = stringField(record, "username") || customerLoginEmail(record);
  const password = stringField(record, "password");
  if (!loginId || !password) {
    return null;
  }

  return panelAccessFrom(record, loginId, password);
}

export type CustomerAccountForm = {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  workPhone: string;
  city: string;
  address: string;
  invoiceAddress: string;
  deliveryAddress: string;
  receiverName: string;
  receiverMobile: string;
  username: string;
  displayName: string;
};

export function ResolvedCustomerAccount(doc: unknown): CustomerAccountForm {
  const record = asRecord(doc);
  const profile = profileMap(record);
  const firstName = stringField(profile, "firstName") || stringField(record, "FirstName");
  const lastName = stringField(profile, "lastName") || stringField(record, "LastName");
  const displayName =
    stringField(profile, "displayName") ||
    `${firstName} ${lastName}`.trim() ||
    stringField(record, "DisplayName") ||
    stringField(record, "username") ||
    "مشتری";

  return {
    firstName,
    lastName,
    email: stringField(profile, "email") || stringField(record, "Email"),
    mobile: stringField(profile, "mobile") || stringField(record, "MobilePhone"),
    workPhone: stringField(profile, "workPhone") || stringField(record, "WorkPhone"),
    city: stringField(profile, "city") || stringField(record, "CityTitle"),
    address: stringField(profile, "address") || stringField(record, "Address"),
    invoiceAddress: stringField(profile, "invoiceAddress"),
    deliveryAddress: stringField(profile, "deliveryAddress"),
    receiverName: stringField(profile, "receiverName"),
    receiverMobile: stringField(profile, "receiverMobile"),
    username: stringField(record, "username") || customerLoginEmail(record),
    displayName,
  };
}

export function SerializeCustomer(doc: unknown): SessionUser {
  const record = asRecord(doc);
  const account = ResolvedCustomerAccount(record);

  return {
    id: String(record._id || ""),
    fullName: account.displayName,
    username: account.username,
    mobile: account.mobile || null,
    email: account.email || null,
    role: CUSTOMER_ROLE,
    joinedAt: JoinedAtFromRecord(record),
  };
}

export async function CustomerHasPanelAccess(id: string): Promise<boolean> {
  if (!id) {
    return false;
  }

  try {
    const record = await DidarCustomer.findById(id).select({ CanAccessToPanel: 1 }).lean();
    return Boolean(record) && IsDidarTrue((record as Record<string, unknown>).CanAccessToPanel);
  } catch {
    return false;
  }
}

export async function UpdateCustomerAccount(id: string, profile: Omit<CustomerAccountForm, "username" | "displayName">): Promise<CustomerAccountForm | null> {
  const record = await DidarCustomer.findById(id).lean();
  if (!record) {
    return null;
  }

  const displayName = `${profile.firstName} ${profile.lastName}`.trim();
  const accountProfile = {
    firstName: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    mobile: profile.mobile,
    workPhone: profile.workPhone,
    city: profile.city,
    address: profile.address,
    invoiceAddress: profile.invoiceAddress,
    deliveryAddress: profile.deliveryAddress,
    receiverName: profile.receiverName,
    receiverMobile: profile.receiverMobile,
    displayName,
  };

  await DidarCustomer.updateOne(
    { _id: id },
    {
      $set: {
        accountProfile,
        FirstName: profile.firstName,
        LastName: profile.lastName,
        DisplayName: displayName,
        Email: profile.email,
        MobilePhone: profile.mobile,
        WorkPhone: profile.workPhone,
        CityTitle: profile.city,
        Address: profile.address,
      },
    }
  );
  const next = await DidarCustomer.findById(id).lean();
  return next ? ResolvedCustomerAccount(next) : null;
}

export async function UpdateCustomerPassword(id: string, currentPassword: string, newPassword: string): Promise<boolean> {
  const record = await DidarCustomer.findById(id).lean();
  if (!record) {
    return false;
  }

  const current = asRecord(record);
  const matches = await VerifyCustomerPassword(current, currentPassword);
  if (!matches) {
    return false;
  }

  const passwordHash = await HashPassword(newPassword);
  await DidarCustomer.updateOne({ _id: id }, { $set: { password: newPassword, passwordHash } });
  return true;
}

function randomPassword(length = 10): string {
  const bytes = crypto.randomBytes(length);
  let value = "";
  for (const byte of bytes) {
    value += PASSWORD_CHARS[byte % PASSWORD_CHARS.length];
  }
  return value;
}

function sanitizeUsernamePart(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function clipLoginId(value: string): string {
  if (value.includes("@")) {
    return value;
  }
  return value.slice(0, USERNAME_MAX);
}

function usernameBase(record: Record<string, unknown>): string {
  const email = customerLoginEmail(record);
  if (email) {
    return email;
  }

  const digits = NormalizeMobile(record.MobilePhone).replace(/\D/g, "");
  const mobile = digits.length >= 10 ? digits.slice(-10) : digits;
  if (mobile) {
    return clipLoginId(`c${mobile}`);
  }

  const code = sanitizeUsernamePart(stringField(record, "CustomerCode", "Code"));
  if (code) {
    return clipLoginId(`c${code}`);
  }

  const id = sanitizeUsernamePart(stringField(record, "Id")).slice(0, 12);
  return clipLoginId(`c${id || "user"}`);
}

function usernameCandidate(base: string, attempt: number): string {
  if (base.includes("@")) {
    if (attempt <= 1) {
      return base;
    }
    const [local, domain] = base.split("@");
    const suffix = String(attempt);
    return `${local.slice(0, Math.max(1, 64 - suffix.length - domain.length - 1))}${suffix}@${domain}`;
  }
  if (attempt <= 1) {
    return base;
  }
  const suffix = String(attempt);
  return clipLoginId(`${base.slice(0, Math.max(1, USERNAME_MAX - suffix.length))}${suffix}`);
}

async function usernameTaken(username: string, exceptId?: string): Promise<boolean> {
  const [member, customer] = await Promise.all([
    Member.exists({ username }),
    DidarCustomer.exists(exceptId ? { username, Id: { $ne: exceptId } } : { username }),
  ]);
  return Boolean(member || customer);
}

async function uniqueUsername(record: Record<string, unknown>): Promise<string> {
  const id = stringField(record, "Id");
  const existing = stringField(record, "username").toLowerCase();
  if (existing && !(await usernameTaken(existing, id))) {
    return existing;
  }

  const base = usernameBase(record) || "cuser";
  for (let attempt = 1; attempt <= 80; attempt += 1) {
    const candidate = usernameCandidate(base, attempt);
    if (candidate.length < 3) {
      continue;
    }
    if (!(await usernameTaken(candidate, id))) {
      return candidate;
    }
  }

  return clipLoginId(`c${crypto.randomBytes(6).toString("hex")}`);
}

function needsCredentials(record: Record<string, unknown>): boolean {
  return !stringField(record, "username") || !stringField(record, "password") || !stringField(record, "passwordHash");
}

async function writeCustomerCredentials(record: Record<string, unknown>): Promise<CustomerPanelAccess> {
  const id = stringField(record, "Id");
  if (!id) {
    throw new Error("مشتری شناسه ندارد.");
  }

  let lastError: unknown;
  for (let round = 0; round < 5; round += 1) {
    try {
      const username = await uniqueUsername({ ...record, username: round ? "" : stringField(record, "username") });
      const keepPassword = stringField(record, "password");
      const keepHash = stringField(record, "passwordHash");
      const password = keepPassword && keepHash ? keepPassword : keepPassword || randomPassword();
      const passwordHash = keepPassword && keepHash && keepPassword === password ? keepHash : await HashPassword(password);
      const patch: Record<string, unknown> = { username, password, passwordHash };

      if (record.CanAccessToPanel == null) {
        patch.CanAccessToPanel = false;
      }

      await DidarCustomer.updateOne({ Id: id }, { $set: patch });

      return panelAccessFrom({ ...record, ...patch }, username, password, IsDidarTrue(patch.CanAccessToPanel ?? record.CanAccessToPanel));
    } catch (err) {
      lastError = err;
      const code = err && typeof err === "object" && "code" in err ? Number((err as { code?: unknown }).code) : 0;
      if (code !== 11000) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("ایمیل ورود مشتری ذخیره نشد.");
}

export async function EnsureCustomerAccess(doc: unknown): Promise<CustomerPanelAccess> {
  const record = asRecord(doc);
  const email = customerLoginEmail(record);
  const currentLogin = stringField(record, "username").toLowerCase();
  const shouldUseEmail = Boolean(email) && currentLogin !== email;

  const current = CustomerAccessFromRecord(record);
  if (current && stringField(record, "passwordHash") && !needsCredentials(record) && !shouldUseEmail) {
    return current;
  }

  return writeCustomerCredentials(record);
}

export async function EnsureCustomerAccessByDidarId(id: string): Promise<CustomerPanelAccess | null> {
  const record = await DidarCustomer.findOne({ Id: id }).lean();
  if (!record) {
    return null;
  }
  return EnsureCustomerAccess(record);
}

async function mapPool<T>(items: T[], size: number, worker: (item: T) => Promise<void>): Promise<void> {
  if (!items.length) {
    return;
  }

  let index = 0;
  async function run(): Promise<void> {
    while (index < items.length) {
      const current = index;
      index += 1;
      await worker(items[current]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(size, items.length) }, () => run()));
}

export async function EnsureCustomerCredentialsForIds(ids: string[]): Promise<number> {
  const uniqueIds = [...new Set(ids.map((id) => String(id || "").trim()).filter(Boolean))];
  if (!uniqueIds.length) {
    return 0;
  }

  const missing = await DidarCustomer.find({
    Id: { $in: uniqueIds },
    $or: [
      { username: { $exists: false } },
      { username: "" },
      { username: null },
      { password: { $exists: false } },
      { password: "" },
      { password: null },
      { passwordHash: { $exists: false } },
      { passwordHash: "" },
      { passwordHash: null },
    ],
  }).lean();

  let count = 0;
  await mapPool(missing, 6, async (record) => {
    await writeCustomerCredentials(asRecord(record));
    count += 1;
  });
  return count;
}

export async function EnsureMissingCustomerCredentials(): Promise<number> {
  const missing = await DidarCustomer.find({
    $or: [
      { username: { $exists: false } },
      { username: "" },
      { username: null },
      { password: { $exists: false } },
      { password: "" },
      { password: null },
      { passwordHash: { $exists: false } },
      { passwordHash: "" },
      { passwordHash: null },
    ],
  })
    .select({ Id: 1 })
    .lean();

  return EnsureCustomerCredentialsForIds(missing.map((item) => String((item as DidarRecord).Id || "")));
}

export async function SetCustomerPanelAccess(id: string, enabled: boolean): Promise<CustomerPanelAccess | null> {
  const record = await DidarCustomer.findOne({ Id: id }).lean();
  if (!record) {
    return null;
  }

  const access = await EnsureCustomerAccess(record);
  await DidarCustomer.updateOne({ Id: id }, { $set: { CanAccessToPanel: enabled } });
  return { ...access, CanAccessToPanel: enabled };
}

export async function ResetCustomerPassword(id: string): Promise<CustomerPanelAccess | null> {
  const record = await DidarCustomer.findOne({ Id: id }).lean();
  if (!record) {
    return null;
  }

  const current = asRecord(record);
  const username = stringField(current, "username") || (await uniqueUsername(current));
  const password = randomPassword();
  const passwordHash = await HashPassword(password);
  await DidarCustomer.updateOne({ Id: id }, { $set: { username, password, passwordHash } });

  return panelAccessFrom({ ...current, username }, username, password);
}

export async function FindCustomerByUsername(username: string): Promise<Record<string, unknown> | null> {
  const record = await DidarCustomer.findOne({ username }).lean();
  return record ? asRecord(record) : null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function uniqueStrings(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.map((value) => String(value || "").trim()).filter(Boolean))];
}

function phoneVariants(digits: string): string[] {
  const ten = digits.length >= 10 ? digits.slice(-10) : digits;
  const local = ten.length === 10 ? `0${ten}` : digits.startsWith("0") ? digits : `0${digits}`;
  return uniqueStrings([
    digits,
    local,
    ten,
    `98${ten}`,
    `+98${ten}`,
    `0098${ten}`,
    `+98${local}`,
    `98${local.replace(/^0/, "")}`,
  ]);
}

function looksLikePhone(identifier: string, digits: string): boolean {
  if (digits.length >= 10 && digits.length <= 13) {
    return true;
  }
  if (/^0?9\d{9}$/.test(digits)) {
    return true;
  }
  return /(?:phone|mobile|tel|۰۹|09|\+98)/i.test(identifier) && digits.length >= 8;
}

async function findCustomersByPhone(digits: string): Promise<Record<string, unknown>[]> {
  const variants = phoneVariants(digits);
  const exact = await DidarCustomer.find({
    $or: [
      { MobilePhone: { $in: variants } },
      { WorkPhone: { $in: variants } },
      { "accountProfile.mobile": { $in: variants } },
      { "accountProfile.workPhone": { $in: variants } },
    ],
  })
    .limit(8)
    .lean();

  if (exact.length) {
    return exact.map((item) => asRecord(item));
  }

  const needle = (digits.length >= 10 ? digits.slice(-10) : digits).split("").map(escapeRegex).join("[\\s()-]*");
  if (needle.length < 8) {
    return [];
  }

  const flexible = await DidarCustomer.find({
    $or: [
      { MobilePhone: { $regex: needle } },
      { WorkPhone: { $regex: needle } },
      { "accountProfile.mobile": { $regex: needle } },
      { "accountProfile.workPhone": { $regex: needle } },
    ],
  })
    .limit(8)
    .lean();

  return flexible.map((item) => asRecord(item));
}

function pushUniqueCustomer(list: Record<string, unknown>[], record: Record<string, unknown> | null | undefined): void {
  if (!record) {
    return;
  }
  const id = stringField(record, "Id") || String(record._id || "");
  if (!id || list.some((item) => stringField(item, "Id") === id || String(item._id || "") === String(record._id || ""))) {
    return;
  }
  list.push(record);
}

export async function FindCustomersForLogin(raw: string): Promise<Record<string, unknown>[]> {
  const identifier = ToEnglishDigits(raw).trim();
  if (!identifier) {
    return [];
  }

  const matches: Record<string, unknown>[] = [];
  const loginId = identifier.toLowerCase();
  const loginPattern = new RegExp(`^${escapeRegex(loginId)}$`, "i");

  const byLogin = await DidarCustomer.findOne({
    $or: [{ username: loginPattern }, { Email: loginPattern }, { "accountProfile.email": loginPattern }],
  }).lean();
  pushUniqueCustomer(matches, byLogin ? asRecord(byLogin) : null);

  const compactId = identifier.replace(/-/g, "").toLowerCase();
  const idPrefix = compactId.slice(0, 8);
  const isHexId = /^[0-9a-f]{8,}$/i.test(compactId);

  if (identifier.includes("-") || isHexId) {
    const uuid =
      compactId.length === 32
        ? `${compactId.slice(0, 8)}-${compactId.slice(8, 12)}-${compactId.slice(12, 16)}-${compactId.slice(16, 20)}-${compactId.slice(20)}`
        : "";
    const exactId = await DidarCustomer.findOne({
      $or: [{ Id: identifier }, { Id: new RegExp(`^${escapeRegex(identifier)}$`, "i") }, ...(uuid ? [{ Id: new RegExp(`^${escapeRegex(uuid)}$`, "i") }] : [])],
    }).lean();
    pushUniqueCustomer(matches, exactId ? asRecord(exactId) : null);

    if (/^[0-9a-f]{8}$/i.test(idPrefix)) {
      const prefixed = await DidarCustomer.find({ Id: new RegExp(`^${escapeRegex(idPrefix)}`, "i") })
        .limit(8)
        .lean();
      for (const item of prefixed) {
        pushUniqueCustomer(matches, asRecord(item));
      }
    }
  }

  const digits = identifier.replace(/\D/g, "");
  if (looksLikePhone(identifier, digits) || (!matches.length && digits.length >= 10)) {
    for (const item of await findCustomersByPhone(digits)) {
      pushUniqueCustomer(matches, item);
    }
  }

  return matches;
}

export async function FindCustomerForLogin(raw: string): Promise<Record<string, unknown> | null> {
  const matches = await FindCustomersForLogin(raw);
  return matches.length === 1 ? matches[0] : null;
}

export async function VerifyCustomerPassword(record: Record<string, unknown>, password: string): Promise<boolean> {
  const hash = stringField(record, "passwordHash");
  if (hash) {
    return ComparePassword(password, hash);
  }

  const stored = stringField(record, "password");
  return Boolean(stored) && stored === password;
}

export async function MarkCustomerLogin(id: string): Promise<void> {
  await DidarCustomer.updateOne({ Id: id }, { $set: { lastPanelLogin: new Date() } });
}
