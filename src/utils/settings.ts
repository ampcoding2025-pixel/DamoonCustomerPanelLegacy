import crypto from "crypto";
import { PanelSettings, SETTINGS_KEY, type PanelSettingsDocument } from "../models/settings";
import { ToEnglishDigits } from "./password";
import {
  DEBUG_SECTIONS,
  EmptyDebugSectionFlags,
  type DebugSectionFlags,
  type DebugSectionId,
} from "../types/debug";
import { ApplyDebugRuntime } from "./debug";

export const DEFAULT_SEPIDAR_API_URL = "http://93.118.163.238:6985";

export function NormalizeGhasedakApiKey(raw: unknown): string {
  let value = ToEnglishDigits(String(raw || ""))
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

let cache: PanelSettingsDocument | null = null;
let cacheAt = 0;
const CACHE_MS = 3000;

export function ClearSettingsCache(): void {
  cache = null;
  cacheAt = 0;
}

async function loadSettings(): Promise<PanelSettingsDocument> {
  if (cache && Date.now() - cacheAt < CACHE_MS) {
    return cache;
  }

  let doc = await PanelSettings.findOne({ key: SETTINGS_KEY }).select(
    "+didarApiKey +sepidarApiKey +sepidarApiPassword +sepidarUserToken +baleBotToken +baleWebhookSecret +smsApiKey +smsApiSecret"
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
  ApplyDebugRuntime(doc.debugModeEnabled === true, readDebugSectionFlags(doc));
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

export async function GetPublicSettings() {
  const settings = await loadSettings();
  const debugModeEnabled = settings.debugModeEnabled === true;
  return {
    registrationEnabled: settings.registrationEnabled !== false,
    debugModeEnabled,
    debugSections: debugModeEnabled ? readDebugSectionFlags(settings) : EmptyDebugSectionFlags(),
  };
}

function readDebugSectionFlags(settings: PanelSettingsDocument): DebugSectionFlags {
  const raw = settings.debugSections as Record<string, unknown> | undefined;
  const empty = EmptyDebugSectionFlags();
  if (!raw) {
    return empty;
  }

  return {
    purchase: raw.purchase === true,
    expert: raw.expert === true,
    sync: raw.sync === true,
    news: raw.news === true,
    developer: raw.developer === true,
  };
}

export async function GetDebugSettings(): Promise<DebugSectionFlags> {
  const settings = await loadSettings();
  if (settings.debugModeEnabled !== true) {
    return EmptyDebugSectionFlags();
  }
  return readDebugSectionFlags(settings);
}

export async function SetDebugModeEnabled(enabled: boolean): Promise<{ debugModeEnabled: boolean; debugSections: DebugSectionFlags }> {
  const settings = await loadSettings();
  settings.set("debugModeEnabled", Boolean(enabled));
  await settings.save();
  ClearSettingsCache();
  const next = await loadSettings();
  const sections = readDebugSectionFlags(next);
  return {
    debugModeEnabled: next.debugModeEnabled === true,
    debugSections: next.debugModeEnabled === true ? sections : EmptyDebugSectionFlags(),
  };
}

export async function SetDebugSection(section: DebugSectionId, enabled: boolean): Promise<DebugSectionFlags> {
  if (!(section in DEBUG_SECTIONS)) {
    throw new Error("Invalid debug section.");
  }

  const settings = await loadSettings();
  if (settings.debugModeEnabled !== true) {
    throw new Error("Debug mode is disabled.");
  }

  const next = readDebugSectionFlags(settings);
  next[section] = Boolean(enabled);
  settings.set("debugSections", next);
  await settings.save();
  ClearSettingsCache();
  ApplyDebugRuntime(true, next);
  return next;
}

export async function GetDeveloperSettings() {
  const settings = await loadSettings();
  const didar = maskSecret(settings.didarApiKey);
  const sepidar = maskSecret(settings.sepidarApiKey);
  const sepidarPassword = maskSecret(settings.sepidarApiPassword || settings.sepidarUserToken);
  const bale = maskSecret(settings.baleBotToken);
  const sms = maskSecret(settings.smsApiKey);
  const smsSecret = maskSecret(settings.smsApiSecret);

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
    smsEnabled: settings.smsEnabled === true,
    smsProvider: "ghasedak",
    smsApiKeySet: sms.set,
    smsApiKeyMasked: sms.masked,
    smsApiSecretSet: smsSecret.set,
    smsApiSecretMasked: smsSecret.masked,
    smsSenderLine: String(settings.smsSenderLine || ""),
    debugModeEnabled: settings.debugModeEnabled === true,
    debugSections: settings.debugModeEnabled === true ? readDebugSectionFlags(settings) : EmptyDebugSectionFlags(),
  };
}

export async function GetDidarApiKey(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.didarApiKey || "").trim();
}

export async function RecordDidarSync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarLastSyncAt = new Date();
  settings.didarLastSyncCount = Number(count) || 0;
  await settings.save();
  ClearSettingsCache();
}

export async function RecordDidarCompanySync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarCompanyLastSyncAt = new Date();
  settings.didarCompanyLastSyncCount = Number(count) || 0;
  await settings.save();
  ClearSettingsCache();
}

export async function RecordDidarCustomerSync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarCustomerLastSyncAt = new Date();
  settings.didarCustomerLastSyncCount = Number(count) || 0;
  await settings.save();
  ClearSettingsCache();
}

export async function RecordDidarProductSync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarProductLastSyncAt = new Date();
  settings.didarProductLastSyncCount = Number(count) || 0;
  await settings.save();
  ClearSettingsCache();
}

export async function RecordDidarDealSync(count: number): Promise<void> {
  const settings = await loadSettings();
  settings.didarDealLastSyncAt = new Date();
  settings.didarDealLastSyncCount = Number(count) || 0;
  await settings.save();
  ClearSettingsCache();
}

export async function SetRegistrationEnabled(enabled: boolean): Promise<boolean> {
  const settings = await loadSettings();
  settings.registrationEnabled = Boolean(enabled);
  await settings.save();
  ClearSettingsCache();
  return settings.registrationEnabled;
}

export async function SetDidarApiKey(value: string) {
  const settings = await loadSettings();
  settings.didarApiKey = String(value || "").trim();
  await settings.save();
  ClearSettingsCache();
  return maskSecret(settings.didarApiKey);
}

function resolveSepidarApiUrl(stored: string): string {
  const value = stored.trim();
  if (!value || /wp-json|damoon-co\.com/i.test(value)) {
    return DEFAULT_SEPIDAR_API_URL;
  }
  return value;
}

export async function GetSepidarApiKey(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.sepidarApiKey || "").trim();
}

export async function GetSepidarApiUrl(): Promise<string> {
  const settings = await loadSettings();
  return resolveSepidarApiUrl(String(settings.sepidarApiUrl || "").trim());
}

export async function GetSepidarApiPassword(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.sepidarApiPassword || settings.sepidarUserToken || "").trim();
}

export async function SetSepidarApiKey(value: string) {
  const settings = await loadSettings();
  settings.sepidarApiKey = String(value || "").trim();
  await settings.save();
  ClearSettingsCache();
  return maskSecret(settings.sepidarApiKey);
}

export async function SetSepidarApiUrl(value: string) {
  const settings = await loadSettings();
  settings.sepidarApiUrl = String(value || "").trim();
  await settings.save();
  ClearSettingsCache();
  return settings.sepidarApiUrl || DEFAULT_SEPIDAR_API_URL;
}

export async function SetSepidarUserToken(value: string) {
  const settings = await loadSettings();
  settings.sepidarUserToken = String(value || "").trim();
  await settings.save();
  ClearSettingsCache();
  return maskSecret(settings.sepidarUserToken);
}

export async function SaveSepidarSettings(input: {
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
    ClearSettingsCache();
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
  ClearSettingsCache();
  return {
    sepidarApiUrl: resolveSepidarApiUrl(String(settings.sepidarApiUrl || "").trim()),
    sepidarApiKey: maskSecret(settings.sepidarApiKey),
    sepidarApiPassword: maskSecret(settings.sepidarApiPassword || settings.sepidarUserToken),
  };
}

export async function IsRegistrationEnabled(): Promise<boolean> {
  const settings = await GetPublicSettings();
  return settings.registrationEnabled;
}

export async function GetBaleBotToken(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.baleBotToken || "").trim();
}

export async function SetBaleBotToken(value: string) {
  const settings = await loadSettings();
  settings.baleBotToken = String(value || "").trim();
  if (!settings.baleBotToken) {
    settings.baleUpdateOffset = 0;
    settings.baleWebhookSecret = "";
  }
  await settings.save();
  ClearSettingsCache();
  return maskSecret(settings.baleBotToken);
}

export async function GetBaleUpdateOffset(): Promise<number> {
  const settings = await loadSettings();
  return Number(settings.baleUpdateOffset) || 0;
}

export async function SetBaleUpdateOffset(value: number): Promise<void> {
  const settings = await loadSettings();
  settings.baleUpdateOffset = Math.max(0, Number(value) || 0);
  await settings.save();
  ClearSettingsCache();
}

export async function GetBaleSupportChatId(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.baleSupportChatId || "").trim();
}

export async function SetBaleSupportChatId(value: string): Promise<string> {
  const settings = await loadSettings();
  settings.baleSupportChatId = String(value || "").trim().slice(0, 64);
  await settings.save();
  ClearSettingsCache();
  return settings.baleSupportChatId;
}

export async function GetBaleWebhookSecret(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.baleWebhookSecret || "").trim();
}

export async function EnsureBaleWebhookSecret(): Promise<string> {
  const settings = await loadSettings();
  let secret = String(settings.baleWebhookSecret || "").trim();
  if (!secret) {
    secret = crypto.randomBytes(24).toString("hex");
    settings.baleWebhookSecret = secret;
    await settings.save();
    ClearSettingsCache();
  }
  return secret;
}

export async function ClearBaleWebhookSecret(): Promise<void> {
  const settings = await loadSettings();
  settings.baleWebhookSecret = "";
  await settings.save();
  ClearSettingsCache();
}

export async function IsSmsEnabled(): Promise<boolean> {
  const settings = await loadSettings();
  return settings.smsEnabled === true;
}

export async function GetSmsProvider(): Promise<string> {
  return "ghasedak";
}

export async function GetSmsApiKey(): Promise<string> {
  const fromEnv = NormalizeGhasedakApiKey(process.env.GHASEDAK_API_KEY);
  if (fromEnv) {
    return fromEnv;
  }
  const settings = await loadSettings();
  return NormalizeGhasedakApiKey(settings.smsApiKey);
}

export async function GetSmsApiSecret(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.smsApiSecret || "").trim();
}

export async function GetSmsSenderLine(): Promise<string> {
  const settings = await loadSettings();
  return String(settings.smsSenderLine || "").trim();
}

export async function SaveSmsSettings(input: {
  enabled?: boolean;
  provider?: string;
  apiKey?: string;
  apiSecret?: string;
  senderLine?: string;
  clearKey?: boolean;
  clearSecret?: boolean;
}) {
  const settings = await loadSettings();

  if (input.enabled != null) {
    settings.smsEnabled = Boolean(input.enabled);
  }

  if (input.provider != null) {
    settings.smsProvider = "ghasedak";
  }

  if (input.clearKey) {
    settings.smsApiKey = "";
  } else if (input.apiKey != null && input.apiKey.trim()) {
    settings.smsApiKey = NormalizeGhasedakApiKey(input.apiKey);
  }

  if (input.clearSecret) {
    settings.smsApiSecret = "";
  } else if (input.apiSecret != null && input.apiSecret.trim()) {
    settings.smsApiSecret = input.apiSecret.trim();
  }

  if (input.senderLine != null) {
    settings.smsSenderLine = String(input.senderLine || "").trim().slice(0, 32);
  }

  await settings.save();
  ClearSettingsCache();
  return GetDeveloperSettings();
}
