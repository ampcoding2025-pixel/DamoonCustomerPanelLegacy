import { AppCache } from "../models/app-cache";

const TEHRAN = "Asia/Tehran";
const SENSITIVE = /password|secret|apikey|api-key|session|captcha|cookie|token|credential/i;

type MemoryEntry = { day: string; fingerprint: string; value: unknown };

const memory = new Map<string, MemoryEntry>();
const pending = new Map<string, Promise<unknown>>();
const flushListeners = new Set<() => void>();

let activeDay = cacheDay();
let maintenanceStarted = false;

export function cacheDay(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: TEHRAN });
}

export function isSameCacheDay(value: unknown): boolean {
  const text = String(value || "").trim();
  if (!text) {
    return false;
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return cacheDay() === text;
  }
  return cacheDay(date) === cacheDay();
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

export function onCacheFlush(listener: () => void): () => void {
  flushListeners.add(listener);
  return () => {
    flushListeners.delete(listener);
  };
}

export async function flushCache(): Promise<void> {
  memory.clear();
  pending.clear();
  await AppCache.deleteMany({}).catch(() => undefined);
  notifyFlush();
}

export async function ensureCacheDay(): Promise<void> {
  const today = cacheDay();
  if (today !== activeDay) {
    activeDay = today;
    await flushCache();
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

export function startCacheMaintenance(): void {
  if (maintenanceStarted) {
    return;
  }
  maintenanceStarted = true;
  activeDay = cacheDay();
  void ensureCacheDay();
  setInterval(() => {
    void ensureCacheDay();
  }, 60_000);
}

export async function cacheGet<T>(key: string): Promise<{ value: T; fingerprint: string } | null> {
  assertSafeKey(key);
  await ensureCacheDay();
  const today = cacheDay();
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

export async function cacheSet(key: string, value: unknown, fingerprint = ""): Promise<void> {
  assertSafeKey(key);
  await ensureCacheDay();
  const today = cacheDay();
  const stored = clone(value);
  memory.set(key, { day: today, fingerprint, value: stored });
  await AppCache.findOneAndUpdate(
    { key },
    { $set: { key, day: today, fingerprint, value: stored } },
    { upsert: true }
  ).catch(() => undefined);
}

export async function cacheInvalidate(key: string): Promise<void> {
  assertSafeKey(key);
  memory.delete(key);
  pending.delete(key);
  await AppCache.deleteOne({ key }).catch(() => undefined);
}

export async function cacheInvalidatePrefix(prefix: string): Promise<void> {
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

export async function cacheRemember<T>(key: string, load: () => Promise<T>, fingerprint = ""): Promise<T> {
  const hit = await cacheGet<T>(key);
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
      await cacheSet(key, value, fingerprint);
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

export function didarRevision(row?: Record<string, unknown> | null): string {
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

export async function invalidateDidarCustomerCache(contactId: string, dealId = ""): Promise<void> {
  const contact = String(contactId || "").trim().toLowerCase();
  const deal = String(dealId || "").trim().toLowerCase();
  if (contact) {
    await cacheInvalidate(`didar:deals:contact:${contact}`);
  }
  if (deal) {
    await Promise.all([
      cacheInvalidate(`didar:deal:${deal}`),
      cacheInvalidate(`didar:deal:v2:${deal}`),
      cacheInvalidate(`didar:docs:${deal}`),
      cacheInvalidate(`didar:invoices:${deal}`),
      cacheInvalidate(`didar:payments:${deal}`),
    ]);
  }
}
