import { PanelSettings, SETTINGS_KEY, type PanelSettingsDocument } from "../models/settings";

let cache: PanelSettingsDocument | null = null;
let cacheAt = 0;
const CACHE_MS = 3000;

export function clearSettingsCache(): void {
  cache = null;
  cacheAt = 0;
}

async function loadSettings(): Promise<PanelSettingsDocument> {
  if (cache && Date.now() - cacheAt < CACHE_MS) {
    return cache;
  }

  let doc = await PanelSettings.findOne({ key: SETTINGS_KEY }).select("+didarApiKey");

  if (!doc) {
    doc = await PanelSettings.create({
      key: SETTINGS_KEY,
      registrationEnabled: true,
      didarApiKey: "",
    });
  }

  cache = doc;
  cacheAt = Date.now();
  return doc;
}

function maskSecret(value: unknown): { set: boolean; masked: string } {
  const raw = String(value || "");

  if (!raw) {
    return { set: false, masked: "" };
  }

  if (raw.length <= 4) {
    return { set: true, masked: "••••" };
  }

  return { set: true, masked: `••••••••${raw.slice(-4)}` };
}

export async function getPublicSettings() {
  const settings = await loadSettings();
  return {
    registrationEnabled: settings.registrationEnabled !== false,
  };
}

export async function getDeveloperSettings() {
  const settings = await loadSettings();
  const didar = maskSecret(settings.didarApiKey);

  return {
    registrationEnabled: settings.registrationEnabled !== false,
    didarApiKeySet: didar.set,
    didarApiKeyMasked: didar.masked,
    didarLastSyncAt: settings.didarLastSyncAt || null,
    didarLastSyncCount: Number(settings.didarLastSyncCount) || 0,
    didarCompanyLastSyncAt: settings.didarCompanyLastSyncAt || null,
    didarCompanyLastSyncCount: Number(settings.didarCompanyLastSyncCount) || 0,
    didarCustomerLastSyncAt: settings.didarCustomerLastSyncAt || null,
    didarCustomerLastSyncCount: Number(settings.didarCustomerLastSyncCount) || 0,
    didarProductLastSyncAt: settings.didarProductLastSyncAt || null,
    didarProductLastSyncCount: Number(settings.didarProductLastSyncCount) || 0,
  };
}

export async function getDidarApiKey(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.didarApiKey || "").trim();
}

export async function recordDidarSync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarLastSyncAt = new Date();
  settings.didarLastSyncCount = Number(count) || 0;
  await settings.save();
  clearSettingsCache();
}

export async function recordDidarCompanySync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarCompanyLastSyncAt = new Date();
  settings.didarCompanyLastSyncCount = Number(count) || 0;
  await settings.save();
  clearSettingsCache();
}

export async function recordDidarCustomerSync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarCustomerLastSyncAt = new Date();
  settings.didarCustomerLastSyncCount = Number(count) || 0;
  await settings.save();
  clearSettingsCache();
}

export async function recordDidarProductSync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarProductLastSyncAt = new Date();
  settings.didarProductLastSyncCount = Number(count) || 0;
  await settings.save();
  clearSettingsCache();
}

export async function setRegistrationEnabled(enabled: boolean): Promise<boolean> {
  const settings = await loadSettings();
  settings.registrationEnabled = Boolean(enabled);
  await settings.save();
  clearSettingsCache();
  return settings.registrationEnabled;
}

export async function setDidarApiKey(value: string) {
  const settings = await loadSettings();
  settings.didarApiKey = String(value || "").trim();
  await settings.save();
  clearSettingsCache();
  return maskSecret(settings.didarApiKey);
}

export async function isRegistrationEnabled(): Promise<boolean> {
  const settings = await getPublicSettings();
  return settings.registrationEnabled;
}
