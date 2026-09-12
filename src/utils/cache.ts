import { AppCache } from "../models/app-cache";

const TEHRAN = "Asia/Tehran";
const SENSITIVE = /password|secret|apikey|api-key|session|captcha|cookie|token|credential/i;

type MemoryEntry = { day: string; fingerprint: string; value: unknown };

const memory = new Map<string, MemoryEntry>();
const pending = new Map<string, Promise<unknown>>();
const flushListeners = new Set<() => void>();

let activeDay = CacheDay();
let maintenanceStarted = false;

export function CacheDay(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: TEHRAN });
}

export function IsSameCacheDay(value: unknown): boolean {
  const text = String(value || "").trim();
  if (!text) {
    return false;
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return CacheDay() === text;
  }
  return CacheDay(date) === CacheDay();
}

function assertSafeKey(key: string): void {
  const next = String(key || "").trim();
  if (!next) {
    throw new Error("Cache key is empty.");
  }
  if (SENSITIVE.test(next)) {
    throw new Error("Sensitive cache keys are not allowed.");
  }
}

function clone<T>(value: T): T {
  if (value == null || typeof value !== "object") {
    return value;
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function notifyFlush(): void {
  for (const listener of flushListeners) {
    try {
      listener();
    } catch {
      /* keep other listeners running */
    }
  }
}

export function OnCacheFlush(listener: () => void): () => void {
  flushListeners.add(listener);
  return () => {
    flushListeners.delete(listener);
  };
}

export async function FlushCache(): Promise<void> {
  memory.clear();
  pending.clear();
  await AppCache.deleteMany({}).catch(() => undefined);
  notifyFlush();
}

export async function EnsureCacheDay(): Promise<void> {
  const today = CacheDay();
  if (today !== activeDay) {
    activeDay = today;
    await FlushCache();
    return;
  }

  const stale = await AppCache.exists({ day: { $ne: today } }).catch(() => null);
  if (stale) {
    await AppCache.deleteMany({ day: { $ne: today } }).catch(() => undefined);
    for (const [key, entry] of memory) {
      if (entry.day !== today) {
        memory.delete(key);
      }
    }
  }
}

export function StartCacheMaintenance(): void {
  if (maintenanceStarted) {
    return;
  }
  maintenanceStarted = true;
  activeDay = CacheDay();
  void EnsureCacheDay();
  setInterval(() => {
    void EnsureCacheDay();
  }, 60_000);
}

export async function CacheGet<T>(key: string): Promise<{ value: T; fingerprint: string } | null> {
  assertSafeKey(key);
  await EnsureCacheDay();
  const today = CacheDay();
  const local = memory.get(key);
  if (local && local.day === today) {
    return { value: clone(local.value as T), fingerprint: local.fingerprint };
  }

  const row = await AppCache.findOne({ key, day: today }).lean().catch(() => null);
  if (!row) {
    memory.delete(key);
    return null;
  }

  const entry: MemoryEntry = {
    day: today,
    fingerprint: String(row.fingerprint || ""),
    value: row.value,
  };
  memory.set(key, entry);
  return { value: clone(entry.value as T), fingerprint: entry.fingerprint };
}

export async function CacheSet(key: string, value: unknown, fingerprint = ""): Promise<void> {
  assertSafeKey(key);
  await EnsureCacheDay();
  const today = CacheDay();
  const stored = clone(value);
  memory.set(key, { day: today, fingerprint, value: stored });
  await AppCache.findOneAndUpdate(
    { key },
    { $set: { key, day: today, fingerprint, value: stored } },
    { upsert: true }
  ).catch(() => undefined);
}

export async function CacheInvalidate(key: string): Promise<void> {
  assertSafeKey(key);
  memory.delete(key);
  pending.delete(key);
  await AppCache.deleteOne({ key }).catch(() => undefined);
}

export async function CacheInvalidatePrefix(prefix: string): Promise<void> {
  const start = String(prefix || "").trim();
  if (!start) {
    return;
  }
  assertSafeKey(start);
  for (const key of [...memory.keys()]) {
    if (key === start || key.startsWith(start)) {
      memory.delete(key);
      pending.delete(key);
    }
  }
  await AppCache.deleteMany({ key: { $regex: `^${start.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}` } }).catch(() => undefined);
}

export async function CacheRemember<T>(key: string, load: () => Promise<T>, fingerprint = ""): Promise<T> {
  const hit = await CacheGet<T>(key);
  if (hit && (!fingerprint || hit.fingerprint === fingerprint)) {
    return hit.value;
  }

  const running = pending.get(key) as Promise<T> | undefined;
  if (running) {
    return clone(await running);
  }

  const task = (async () => {
    const value = await load();
    if (value !== null && value !== undefined) {
      await CacheSet(key, value, fingerprint);
    }
    return value;
  })();

  pending.set(key, task);
  try {
    return clone(await task);
  } finally {
    pending.delete(key);
  }
}

export function DidarRevision(row?: Record<string, unknown> | null): string {
  if (!row) {
    return "";
  }
  return [
    row.LastUpdateTime,
    row.LastUpdate,
    row.Status,
    row.PipelineStageId,
    row.Price,
    row.FinalAdjustmentPrice,
    row.IsPaid,
    row.IsCanceled,
  ]
    .map((value) => String(value ?? "").trim())
    .join("|");
}

export async function InvalidateDidarCustomerCache(contactId: string, dealId = ""): Promise<void> {
  const contact = String(contactId || "").trim().toLowerCase();
  const deal = String(dealId || "").trim().toLowerCase();
  if (contact) {
    await Promise.all([
      CacheInvalidate(`didar:deals:contact:${contact}`),
      CacheInvalidate(`didar:deals:contact:v2:${contact}`),
      CacheInvalidate(`didar:deals:contact:live:${contact}`),
    ]);
  }
  if (deal) {
    await Promise.all([
      CacheInvalidate(`didar:deal:${deal}`),
      CacheInvalidate(`didar:deal:v2:${deal}`),
      CacheInvalidate(`didar:docs:${deal}`),
      CacheInvalidate(`didar:invoices:${deal}`),
      CacheInvalidate(`didar:payments:${deal}`),
    ]);
  }
}
