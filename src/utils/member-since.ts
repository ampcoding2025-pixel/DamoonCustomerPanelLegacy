import { Member } from "../models/member";
import { DidarCustomer } from "../models/didar-customer";
import { DidarUser } from "../models/didar-user";
import { CUSTOMER_ROLE, EXPERT_ROLE, type SessionUser } from "../types/user";

/** Turns a Didar/Mongo date value into an ISO string. */
export function IsoFromUnknown(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  const text = String(value ?? "").trim();
  if (!text) {
    return null;
  }

  const msMatch = text.match(/\/Date\((-?\d+)/);
  if (msMatch) {
    const date = new Date(Number(msMatch[1]));
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Picks the earliest membership timestamp from a record. */
export function JoinedAtFromRecord(record: Record<string, unknown> | null | undefined): string | null {
  if (!record) {
    return null;
  }

  for (const key of ["RegisterTime", "CreationTime", "CreatedTime", "createdAt"]) {
    const iso = IsoFromUnknown(record[key]);
    if (iso) {
      return iso;
    }
  }

  return null;
}

/** Formats membership as years together for the mini profile. */
export function MemberSinceLabel(iso?: string | null): string {
  if (!iso) {
    return "";
  }

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const now = new Date();
  let years = now.getFullYear() - date.getFullYear();
  const anniversary = new Date(now.getFullYear(), date.getMonth(), date.getDate());
  if (now < anniversary) {
    years -= 1;
  }
  years = Math.max(0, years);

  if (years < 1) {
    return "کمتر از یک سال است که همراه ما هستید";
  }

  return `${years.toLocaleString("fa-IR")} سال است که همراه ما هستید`;
}

/** Loads joinedAt for sessions created before this field existed. */
export async function LookupJoinedAt(user: Pick<SessionUser, "id" | "role">): Promise<string | null> {
  if (!user.id) {
    return null;
  }

  if (user.role === CUSTOMER_ROLE) {
    const row = await DidarCustomer.findById(user.id).lean();
    return JoinedAtFromRecord(row as Record<string, unknown> | null);
  }

  if (user.role === EXPERT_ROLE) {
    const row = await DidarUser.findById(user.id).lean();
    return JoinedAtFromRecord(row as Record<string, unknown> | null);
  }

  const member = await Member.findById(user.id).select({ createdAt: 1 }).lean();
  return IsoFromUnknown(member?.createdAt);
}
