import crypto from "crypto";
import { PanelSettings, SETTINGS_KEY, type PanelSettingsDocument } from "../models/settings";

export const DEFAULT_SEPIDAR_API_URL = "http://93.118.163.238:6985";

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

  let doc = await PanelSettings.findOne({ key: SETTINGS_KEY }).select(
    "+didarApiKey +sepidarApiKey +sepidarApiPassword +sepidarUserToken +baleBotToken +baleWebhookSecret"
  );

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
  const sepidar = maskSecret(settings.sepidarApiKey);
  const sepidarPassword = maskSecret(settings.sepidarApiPassword || settings.sepidarUserToken);
  const bale = maskSecret(settings.baleBotToken);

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
    didarDealLastSyncAt: settings.didarDealLastSyncAt || null,
    didarDealLastSyncCount: Number(settings.didarDealLastSyncCount) || 0,
    sepidarApiUrl: resolveSepidarApiUrl(String(settings.sepidarApiUrl || "").trim()),
    sepidarApiKeySet: sepidar.set,
    sepidarApiKeyMasked: sepidar.masked,
    sepidarApiPasswordSet: sepidarPassword.set,
    sepidarApiPasswordMasked: sepidarPassword.masked,
    baleBotTokenSet: bale.set,
    baleBotTokenMasked: bale.masked,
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

export async function recordDidarDealSync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarDealLastSyncAt = new Date();
  settings.didarDealLastSyncCount = Number(count) || 0;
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

function resolveSepidarApiUrl(stored: string): string {
  const value = stored.trim();
  if (!value || /wp-json|damoon-co\.com/i.test(value)) {
    return DEFAULT_SEPIDAR_API_URL;
  }
  return value;
}

export async function getSepidarApiKey(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.sepidarApiKey || "").trim();
}

export async function getSepidarApiUrl(): Promise<string> {
  const settings = await loadSettings();
  return resolveSepidarApiUrl(String(settings.sepidarApiUrl || "").trim());
}

export async function getSepidarApiPassword(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.sepidarApiPassword || settings.sepidarUserToken || "").trim();
}

export async function setSepidarApiKey(value: string) {
  const settings = await loadSettings();
  settings.sepidarApiKey = String(value || "").trim();
  await settings.save();
  clearSettingsCache();
  return maskSecret(settings.sepidarApiKey);
}

export async function setSepidarApiUrl(value: string) {
  const settings = await loadSettings();
  settings.sepidarApiUrl = String(value || "").trim();
  await settings.save();
  clearSettingsCache();
  return settings.sepidarApiUrl || DEFAULT_SEPIDAR_API_URL;
}

export async function setSepidarUserToken(value: string) {
  const settings = await loadSettings();
  settings.sepidarUserToken = String(value || "").trim();
  await settings.save();
  clearSettingsCache();
  return maskSecret(settings.sepidarUserToken);
}

export async function saveSepidarSettings(input: {
  apiUrl?: string;
  apiKey?: string;
  password?: string;
  clearKey?: boolean;
  clearPassword?: boolean;
  clearAll?: boolean;
}) {
  const settings = await loadSettings();

  if (input.clearAll) {
    settings.sepidarApiKey = "";
    settings.sepidarApiPassword = "";
    settings.sepidarUserToken = "";
    settings.sepidarApiUrl = "";
    await settings.save();
    clearSettingsCache();
    return {
      sepidarApiUrl: DEFAULT_SEPIDAR_API_URL,
      sepidarApiKey: maskSecret(""),
      sepidarApiPassword: maskSecret(""),
    };
  }

  if (input.clearKey) {
    settings.sepidarApiKey = "";
  } else if (input.apiKey != null && input.apiKey.trim()) {
    settings.sepidarApiKey = input.apiKey.trim();
  }

  if (input.clearPassword) {
    settings.sepidarApiPassword = "";
    settings.sepidarUserToken = "";
  } else if (input.password != null && input.password.trim()) {
    settings.sepidarApiPassword = input.password.trim();
    settings.sepidarUserToken = "";
  }

  if (input.apiUrl != null && input.apiUrl.trim()) {
    settings.sepidarApiUrl = resolveSepidarApiUrl(input.apiUrl.trim());
  }

  await settings.save();
  clearSettingsCache();
  return {
    sepidarApiUrl: resolveSepidarApiUrl(String(settings.sepidarApiUrl || "").trim()),
    sepidarApiKey: maskSecret(settings.sepidarApiKey),
    sepidarApiPassword: maskSecret(settings.sepidarApiPassword || settings.sepidarUserToken),
  };
}

export async function isRegistrationEnabled(): Promise<boolean> {
  const settings = await getPublicSettings();
  return settings.registrationEnabled;
}

export async function getBaleBotToken(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.baleBotToken || "").trim();
}

export async function setBaleBotToken(value: string) {
  const settings = await loadSettings();
  settings.baleBotToken = String(value || "").trim();
  if (!settings.baleBotToken) {
    settings.baleUpdateOffset = 0;
    settings.baleWebhookSecret = "";
  }
  await settings.save();
  clearSettingsCache();
  return maskSecret(settings.baleBotToken);
}

export async function getBaleUpdateOffset(): Promise<number> {
  const settings = await loadSettings();
  return Number(settings.baleUpdateOffset) || 0;
}

export async function setBaleUpdateOffset(value: number): Promise<void> {
  const settings = await loadSettings();
  settings.baleUpdateOffset = Math.max(0, Number(value) || 0);
  await settings.save();
  clearSettingsCache();
}

export async function getBaleSupportChatId(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.baleSupportChatId || "").trim();
}

export async function setBaleSupportChatId(value: string): Promise<string> {
  const settings = await loadSettings();
  settings.baleSupportChatId = String(value || "").trim().slice(0, 64);
  await settings.save();
  clearSettingsCache();
  return settings.baleSupportChatId;
}

export async function getBaleWebhookSecret(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.baleWebhookSecret || "").trim();
}

export async function ensureBaleWebhookSecret(): Promise<string> {
  const settings = await loadSettings();
  let secret = String(settings.baleWebhookSecret || "").trim();
  if (!secret) {
    secret = crypto.randomBytes(24).toString("hex");
    settings.baleWebhookSecret = secret;
    await settings.save();
    clearSettingsCache();
  }
  return secret;
}

export async function clearBaleWebhookSecret(): Promise<void> {
  const settings = await loadSettings();
  settings.baleWebhookSecret = "";
  await settings.save();
  clearSettingsCache();
}
