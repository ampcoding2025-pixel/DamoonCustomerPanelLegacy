import { BaleMessage } from "../models/bale-message";
import { buildDidarDealUrl } from "./didar";
import { findExpertBaleChatIdByOwnerId, normalizeBaleChatId } from "./expert-access";
import { readPurchaseFile, type PurchaseAttachment } from "./purchase-files";
import { getBaleBotToken, getBaleSupportChatId, getBaleWebhookSecret, ensureBaleWebhookSecret, clearBaleWebhookSecret } from "./settings";
import {
  applyBaleContactToUser,
  applyBaleNameAnswer,
  findBaleUserByChatId,
  findBaleUsersByChatIds,
  formatIncomingBaleMessageText,
  isLikelyPhoneText,
  markBalePhonePromptSent,
  normalizeBalePhone,
  recordBaleUserMessage,
  upsertBaleUserFromIncoming,
  hasBalePhonePromptBeenSent,
  syncBaleUsersFromMessages,
  type BaleIncomingContact,
} from "./bale-users";
import config from "../config";

const BALE_PHONE_PROMPT =
  "در صورتی که میخواهید پیامی ارسال کنید ابتدا شماره تلفن خود را وارد کنید ، نگران نباشید شماره شما نزد ما محفوظ است و تنها جهت سرعت بخشیدن برای پشتیبانی و ارتباط مستقیم استفاده خواهد شد";

const BALE_PHONE_REMINDER = "برای ادامه، لطفاً شماره تماس خود را با دکمه «ارسال شماره تماس» بفرستید.";
const BALE_FIRST_NAME_PROMPT = "ممنون. لطفاً نام خود را بنویسید.";
const BALE_LAST_NAME_PROMPT = "حالا نام خانوادگی خود را بنویسید.";
const BALE_ONBOARDING_DONE =
  "اطلاعات شما ثبت شد. از این پس پیام‌های شما دریافت می‌شود و تیم پشتیبانی در اسرع وقت پاسخ می‌دهد.";

const BALE_API_BASE = "https://tapi.bale.ai/bot";

interface BaleChat {
  id: number;
  type?: string;
  title?: string;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface BaleUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface BaleContact {
  phone_number?: string;
  first_name?: string;
  last_name?: string;
  user_id?: number;
}

interface BaleMessagePayload {
  message_id: number;
  from?: BaleUser;
  chat: BaleChat;
  date: number;
  text?: string;
  contact?: BaleContact;
}

interface BaleUpdate {
  update_id: number;
  message?: BaleMessagePayload;
}

interface BaleApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

export class BaleApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BaleApiError";
  }
}

export class BaleSendError extends BaleApiError {
  item: BaleMessageView;

  constructor(message: string, item: BaleMessageView) {
    super(message);
    this.name = "BaleSendError";
    this.item = item;
  }
}

export interface BaleMessageView {
  id: string;
  direction: "in" | "out";
  chatId: string;
  chatTitle: string;
  senderName: string;
  senderPhone: string;
  senderLabel: string;
  text: string;
  status: string;
  error: string;
  createdAt: Date;
}

export interface BaleMessageQuery {
  direction?: "" | "in" | "out";
  status?: "" | "sent" | "failed" | "received";
  chatId?: string;
  q?: string;
  hideCommands?: boolean;
  page?: number;
  limit?: number;
}

export interface BaleMessagesPage {
  messages: BaleMessageView[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parseBaleMessageQuery(input: Record<string, unknown>): BaleMessageQuery & { page: number; limit: number } {
  const page = Math.max(1, Math.floor(Number(input.page) || 1));
  const limit = Math.min(50, Math.max(5, Math.floor(Number(input.limit) || 10)));
  const direction = input.direction === "in" || input.direction === "out" ? input.direction : "";
  const status =
    input.status === "sent" || input.status === "failed" || input.status === "received" ? input.status : "";
  const chatId = String(input.chatId || "").trim().slice(0, 64);
  const q = String(input.q || "").trim().slice(0, 120);
  const hideCommands = input.hideCommands === true || input.hideCommands === "1" || input.hideCommands === "true";

  return { direction, status, chatId, q, hideCommands, page, limit };
}

export function isBaleCommandText(text: unknown): boolean {
  return /^\s*\//.test(String(text || "").trim());
}

function buildBaleMessageFilter(query: BaleMessageQuery): Record<string, unknown> {
  const and: Record<string, unknown>[] = [];

  if (query.direction === "in" || query.direction === "out") {
    and.push({ direction: query.direction });
  }

  if (query.status === "sent" || query.status === "failed" || query.status === "received") {
    and.push({ status: query.status });
  }

  if (query.chatId) {
    and.push({ chatId: query.chatId });
  }

  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), "i");
    and.push({ $or: [{ text: rx }, { chatTitle: rx }, { senderName: rx }, { sentByName: rx }, { chatId: rx }] });
  }

  if (query.hideCommands) {
    and.push({
      $or: [{ direction: { $ne: "in" } }, { text: { $not: /^\s*\// } }],
    });
  }

  if (!and.length) {
    return {};
  }
  if (and.length === 1) {
    return and[0];
  }
  return { $and: and };
}

function serializeBaleMessage(
  row: {
    _id: unknown;
    direction?: string;
    chatId?: string;
    chatTitle?: string;
    senderName?: string;
    sentByName?: string;
    text?: string;
    status?: string;
    error?: string;
    createdAt?: Date;
  },
  userLookup?: Map<string, { displayName: string; phoneNumber: string }>
): BaleMessageView {
  const direction = row.direction === "out" ? "out" : "in";
  const chatId = String(row.chatId || "");
  const knownUser = direction === "in" ? userLookup?.get(chatId) : undefined;
  const senderPhone = knownUser?.phoneNumber || "";
  const senderName =
    (direction === "in" && knownUser?.displayName) ||
    String(row.senderName || "") ||
    (direction === "out" ? String(row.sentByName || "پنل") : "کاربر");
  const senderLabel = senderPhone ? `${senderName} · ${senderPhone}` : senderName;

  return {
    id: String(row._id),
    direction,
    chatId,
    chatTitle: String(row.chatTitle || row.chatId || ""),
    senderName,
    senderPhone,
    senderLabel,
    text: String(row.text || ""),
    status: String(row.status || "received"),
    error: String(row.error || ""),
    createdAt: row.createdAt || new Date(),
  };
}

export async function isBaleConfigured(): Promise<boolean> {
  const token = await getBaleBotToken();
  return Boolean(token);
}

function chatLabel(chat: BaleChat): string {
  const title = String(chat.title || "").trim();
  if (title) {
    return title;
  }

  const name = [chat.first_name, chat.last_name].filter(Boolean).join(" ").trim();
  if (name) {
    return name;
  }

  if (chat.username) {
    return `@${chat.username}`;
  }

  return String(chat.id);
}

function userLabel(user?: BaleUser): string {
  if (!user) {
    return "";
  }

  const name = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  if (name) {
    return name;
  }

  if (user.username) {
    return `@${user.username}`;
  }

  return String(user.id);
}

async function baleRequest<T>(method: string, body?: Record<string, unknown>, tokenOverride?: string): Promise<T> {
  const token = String(tokenOverride || (await getBaleBotToken())).trim();
  if (!token) {
    throw new BaleApiError("توکن ربات بله تنظیم نشده است.");
  }

  const url = `${BALE_API_BASE}${token}/${method}`;
  const options: RequestInit = body
    ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    : { method: "GET" };

  let res: Response;
  try {
    res = await fetch(url, options);
  } catch (err) {
    throw new BaleApiError(err instanceof Error ? err.message : "اتصال به API بله برقرار نشد.");
  }

  let payload: BaleApiResponse<T>;
  try {
    payload = (await res.json()) as BaleApiResponse<T>;
  } catch {
    throw new BaleApiError("پاسخ نامعتبر از API بله دریافت شد.");
  }

  if (!payload.ok) {
    throw new BaleApiError(payload.description || "درخواست به API بله ناموفق بود.");
  }

  return payload.result as T;
}

async function baleMultipartRequest<T>(
  method: string,
  fields: Record<string, string>,
  fileField: string,
  buffer: Buffer,
  filename: string,
  mime: string
): Promise<T> {
  const token = String(await getBaleBotToken()).trim();
  if (!token) {
    throw new BaleApiError("توکن ربات بله تنظیم نشده است.");
  }

  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }
  form.append(fileField, new Blob([new Uint8Array(buffer)], { type: mime || "application/octet-stream" }), filename);

  const url = `${BALE_API_BASE}${token}/${method}`;
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", body: form });
  } catch (err) {
    throw new BaleApiError(err instanceof Error ? err.message : "اتصال به API بله برقرار نشد.");
  }

  let payload: BaleApiResponse<T>;
  try {
    payload = (await res.json()) as BaleApiResponse<T>;
  } catch {
    throw new BaleApiError("پاسخ نامعتبر از API بله دریافت شد.");
  }

  if (!payload.ok) {
    throw new BaleApiError(payload.description || "درخواست به API بله ناموفق بود.");
  }

  return payload.result as T;
}

function isImageMime(mime: string): boolean {
  return String(mime || "").toLowerCase().startsWith("image/");
}

type BaleInlineKeyboardMarkup = {
  inline_keyboard: Array<Array<{ text: string; url?: string }>>;
};

type BaleReplyKeyboardMarkup = {
  keyboard: Array<Array<{ text: string; request_contact?: boolean }>>;
  resize_keyboard?: boolean;
  one_time_keyboard?: boolean;
};

type BaleReplyKeyboardRemove = {
  remove_keyboard: true;
};

type BaleReplyMarkup = BaleInlineKeyboardMarkup | BaleReplyKeyboardMarkup | BaleReplyKeyboardRemove;

function buildDidarReplyMarkup(url: string): BaleInlineKeyboardMarkup | undefined {
  const value = String(url || "").trim();
  if (!value) {
    return undefined;
  }
  return {
    inline_keyboard: [[{ text: "مشاهده در دیدار", url: value }]],
  };
}

function appendReplyMarkup(body: Record<string, unknown>, replyMarkup?: BaleReplyMarkup): void {
  if (replyMarkup) {
    body.reply_markup = replyMarkup;
  }
}

function replyMarkupFields(replyMarkup?: BaleReplyMarkup): Record<string, string> {
  if (!replyMarkup) {
    return {};
  }
  return { reply_markup: JSON.stringify(replyMarkup) };
}

function contactRequestKeyboard(): BaleReplyKeyboardMarkup {
  return {
    keyboard: [[{ text: "ارسال شماره تماس", request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}

function removeReplyKeyboard(): BaleReplyKeyboardRemove {
  return { remove_keyboard: true };
}

async function sendBalePhonePrompt(chatId: string, fullPrompt: boolean): Promise<void> {
  await sendBaleMessage({
    chatId,
    text: fullPrompt ? BALE_PHONE_PROMPT : BALE_PHONE_REMINDER,
    replyMarkup: contactRequestKeyboard(),
    sentBy: { fullName: "ربات" },
  });
}

async function forwardCustomerMessageToSupport(input: {
  chatId: string;
  senderName: string;
  text: string;
}): Promise<void> {
  const supportChatId = normalizeBaleChatId(await getBaleSupportChatId());
  const customerChatId = normalizeBaleChatId(input.chatId);
  if (!supportChatId || !customerChatId || supportChatId === customerChatId) {
    return;
  }

  const user = await findBaleUserByChatId(customerChatId);
  const lines = [
    "📩 پیام جدید مشتری",
    user?.displayName ? `نام: ${user.displayName}` : `فرستنده: ${input.senderName}`,
    user?.phoneNumber ? `شماره: ${user.phoneNumber}` : "",
    `chat_id: ${customerChatId}`,
    "",
    input.text,
  ].filter(Boolean);

  try {
    await sendBaleMessage({
      chatId: supportChatId,
      text: lines.join("\n").slice(0, 4096),
      sentBy: { fullName: "سیستم" },
    });
  } catch (err) {
    if (config.nodeEnv !== "production") {
      console.error("Bale support forward failed:", err);
    }
  }
}

async function handleIncomingBaleUserMessage(message: BaleMessagePayload): Promise<void> {
  if (message.chat.type && message.chat.type !== "private") {
    return;
  }

  const chatId = String(message.chat.id);
  const from = message.from;
  const baleUserId = String(from?.id || chatId);
  if (!baleUserId) {
    return;
  }

  let user = await upsertBaleUserFromIncoming({
    baleUserId,
    chatId,
    username: from?.username,
    profileFirstName: from?.first_name,
    profileLastName: from?.last_name,
  });

  await recordBaleUserMessage(chatId);

  if (message.contact) {
    try {
      const result = await applyBaleContactToUser(chatId, message.contact as BaleIncomingContact);
      user = result.user;
      if (result.completed) {
        await sendBaleMessage({
          chatId,
          text: BALE_ONBOARDING_DONE,
          replyMarkup: removeReplyKeyboard(),
          sentBy: { fullName: "ربات" },
        });
        return;
      }

      if (user.onboardingStep === "lastName") {
        await sendBaleMessage({ chatId, text: BALE_LAST_NAME_PROMPT, sentBy: { fullName: "ربات" } });
      } else {
        await sendBaleMessage({ chatId, text: BALE_FIRST_NAME_PROMPT, sentBy: { fullName: "ربات" } });
      }
    } catch {
      await sendBalePhonePrompt(chatId, true);
      await markBalePhonePromptSent(chatId);
    }
    return;
  }

  const text = String(message.text || "").trim();
  if (!text) {
    return;
  }

  if (!user.phoneNumber) {
    const typedPhone = isLikelyPhoneText(text) ? normalizeBalePhone(text) : "";
    if (typedPhone) {
      try {
        const result = await applyBaleContactToUser(chatId, { phone_number: typedPhone });
        user = result.user;
        await sendBaleMessage({ chatId, text: BALE_FIRST_NAME_PROMPT, sentBy: { fullName: "ربات" } });
        return;
      } catch {
        /* fall through to contact button prompt */
      }
    }

    const fullPrompt = !(await hasBalePhonePromptBeenSent(chatId));
    await sendBalePhonePrompt(chatId, fullPrompt);
    await markBalePhonePromptSent(chatId);
    return;
  }

  if (user.onboardingStep === "firstName") {
    try {
      await applyBaleNameAnswer(chatId, "firstName", text);
      await sendBaleMessage({ chatId, text: BALE_LAST_NAME_PROMPT, sentBy: { fullName: "ربات" } });
    } catch {
      await sendBaleMessage({
        chatId,
        text: "لطفاً نام خود را به‌صورت متنی وارد کنید.",
        sentBy: { fullName: "ربات" },
      });
    }
    return;
  }

  if (user.onboardingStep === "lastName") {
    try {
      await applyBaleNameAnswer(chatId, "lastName", text);
      await sendBaleMessage({
        chatId,
        text: BALE_ONBOARDING_DONE,
        replyMarkup: removeReplyKeyboard(),
        sentBy: { fullName: "ربات" },
      });
    } catch {
      await sendBaleMessage({
        chatId,
        text: "لطفاً نام خانوادگی خود را به‌صورت متنی وارد کنید.",
        sentBy: { fullName: "ربات" },
      });
    }
  }
}

async function logOutboundBaleMessage(input: {
  chatId: string;
  chatTitle: string;
  senderName: string;
  text: string;
  baleMessageId?: number;
  status: "sent" | "failed";
  error?: string;
  sentBy?: { id?: string; fullName?: string } | null;
}): Promise<BaleMessageView> {
  try {
    const doc = await BaleMessage.create({
      direction: "out",
      chatId: input.chatId,
      chatTitle: input.chatTitle,
      senderName: input.senderName,
      text: input.text,
      baleMessageId: input.baleMessageId,
      status: input.status,
      error: input.error || "",
      sentById: String(input.sentBy?.id || ""),
      sentByName: String(input.sentBy?.fullName || ""),
    });
    return serializeBaleMessage(doc.toObject());
  } catch {
    return {
      id: "",
      direction: "out",
      chatId: input.chatId,
      chatTitle: input.chatTitle,
      senderName: input.senderName,
      senderPhone: "",
      senderLabel: input.senderName,
      text: input.text,
      status: input.status,
      error: input.error || "",
      createdAt: new Date(),
    };
  }
}

async function sendBalePhoto(input: {
  chatId: string;
  buffer: Buffer;
  filename: string;
  mime: string;
  caption?: string;
  replyMarkup?: BaleInlineKeyboardMarkup;
  sentBy?: { id?: string; fullName?: string } | null;
}): Promise<BaleMessageView> {
  const chatId = String(input.chatId || "").trim();
  const caption = String(input.caption || "").trim();

  const result = await baleMultipartRequest<BaleMessagePayload>(
    "sendPhoto",
    {
      chat_id: chatId,
      ...(caption ? { caption } : {}),
      ...replyMarkupFields(input.replyMarkup),
    },
    "photo",
    input.buffer,
    input.filename,
    input.mime
  );

  return logOutboundBaleMessage({
    chatId: String(result.chat.id),
    chatTitle: chatLabel(result.chat),
    senderName: input.sentBy?.fullName || "سیستم",
    text: caption || `📎 ${input.filename}`,
    baleMessageId: result.message_id,
    status: "sent",
    sentBy: input.sentBy,
  });
}

async function sendBaleDocument(input: {
  chatId: string;
  buffer: Buffer;
  filename: string;
  mime: string;
  caption?: string;
  replyMarkup?: BaleInlineKeyboardMarkup;
  sentBy?: { id?: string; fullName?: string } | null;
}): Promise<BaleMessageView> {
  const chatId = String(input.chatId || "").trim();
  const caption = String(input.caption || "").trim();

  const result = await baleMultipartRequest<BaleMessagePayload>(
    "sendDocument",
    {
      chat_id: chatId,
      ...(caption ? { caption } : {}),
      ...replyMarkupFields(input.replyMarkup),
    },
    "document",
    input.buffer,
    input.filename,
    input.mime
  );

  return logOutboundBaleMessage({
    chatId: String(result.chat.id),
    chatTitle: chatLabel(result.chat),
    senderName: input.sentBy?.fullName || "سیستم",
    text: caption || `📎 ${input.filename}`,
    baleMessageId: result.message_id,
    status: "sent",
    sentBy: input.sentBy,
  });
}

export async function verifyBaleBotToken(token: string): Promise<{ id: number; username?: string; firstName?: string }> {
  const value = String(token || "").trim();
  if (!value) {
    throw new BaleApiError("توکن ربات بله خالی است.");
  }

  const bot = await baleRequest<BaleUser>("getMe", undefined, value);
  if (!bot?.id) {
    throw new BaleApiError("پاسخ نامعتبر از getMe دریافت شد.");
  }

  return {
    id: bot.id,
    username: bot.username,
    firstName: bot.first_name,
  };
}

export type BaleWebhookStatus = {
  active: boolean;
  url: string;
  localUrl: string;
  pendingUpdates: number;
  lastError: string;
  publicUrlRequired: boolean;
};

export function buildBaleWebhookUrl(publicBaseUrl: string, secret: string): string {
  const base = String(publicBaseUrl || "").trim().replace(/\/$/, "");
  const key = String(secret || "").trim();
  if (!base || !key) {
    return "";
  }
  return `${base}/webhooks/bale/${encodeURIComponent(key)}`;
}

export async function verifyBaleWebhookSecret(secret: string): Promise<boolean> {
  const expected = await getBaleWebhookSecret();
  const received = String(secret || "").trim();
  return Boolean(expected && received && expected === received);
}

async function callBaleWebhookMethod(method: string, body?: Record<string, unknown>): Promise<unknown> {
  const paths = [method, method.charAt(0).toUpperCase() + method.slice(1)];
  let lastError: unknown;
  for (const path of paths) {
    try {
      return await baleRequest<unknown>(path, body);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new BaleApiError("درخواست webhook به API بله ناموفق بود.");
}

export async function deleteBaleWebhook(): Promise<void> {
  if (!(await getBaleBotToken())) {
    return;
  }
  try {
    await callBaleWebhookMethod("deleteWebhook");
  } catch {
    /* ignore when token missing or webhook already removed */
  }
  await clearBaleWebhookSecret();
}

export async function registerBaleWebhook(publicBaseUrl: string): Promise<{ url: string }> {
  const base = String(publicBaseUrl || "").trim().replace(/\/$/, "");
  if (!base) {
    throw new BaleApiError("برای webhook مقدار PUBLIC_URL را در تنظیمات سرور مشخص کنید.");
  }
  if (!base.startsWith("https://")) {
    throw new BaleApiError("آدرس webhook باید HTTPS باشد (مثلاً https://panel.example.com).");
  }

  const secret = await ensureBaleWebhookSecret();
  const url = buildBaleWebhookUrl(base, secret);
  await callBaleWebhookMethod("setWebhook", { url });
  return { url };
}

export async function ensureBaleWebhookRegistered(publicBaseUrl: string): Promise<string> {
  if (!(await isBaleConfigured())) {
    return "";
  }
  const base = String(publicBaseUrl || "").trim();
  if (!base) {
    return "";
  }
  const result = await registerBaleWebhook(base);
  return result.url;
}

export async function getBaleWebhookStatus(publicBaseUrl = ""): Promise<BaleWebhookStatus> {
  const base = String(publicBaseUrl || "").trim().replace(/\/$/, "");
  const secret = await getBaleWebhookSecret();
  const localUrl = buildBaleWebhookUrl(base, secret);
  if (!(await isBaleConfigured())) {
    return {
      active: false,
      url: "",
      localUrl,
      pendingUpdates: 0,
      lastError: "",
      publicUrlRequired: !base,
    };
  }

  try {
    const info = (await callBaleWebhookMethod("getWebhookInfo")) as {
      url?: string;
      pending_update_count?: number;
      last_error_message?: string;
    };
    return {
      active: Boolean(String(info?.url || "").trim()),
      url: String(info?.url || ""),
      localUrl,
      pendingUpdates: Math.max(0, Number(info?.pending_update_count) || 0),
      lastError: String(info?.last_error_message || "").trim(),
      publicUrlRequired: !base,
    };
  } catch (err) {
    return {
      active: false,
      url: "",
      localUrl,
      pendingUpdates: 0,
      lastError: err instanceof Error ? err.message : "وضعیت webhook دریافت نشد.",
      publicUrlRequired: !base,
    };
  }
}

export async function processBaleUpdate(update: BaleUpdate): Promise<boolean> {
  const message = update.message;
  if (!message) {
    return false;
  }

  const text = formatIncomingBaleMessageText({
    text: message.text,
    contact: message.contact as BaleIncomingContact | undefined,
  });
  if (!text) {
    return false;
  }

  try {
    await BaleMessage.create({
      direction: "in",
      chatId: String(message.chat.id),
      chatTitle: chatLabel(message.chat),
      senderName: userLabel(message.from),
      text,
      baleUpdateId: update.update_id,
      baleMessageId: message.message_id,
      status: "received",
    });
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && Number(err.code) === 11000) {
      return false;
    }
    throw err;
  }

  try {
    await handleIncomingBaleUserMessage(message);
  } catch (err) {
    if (config.nodeEnv !== "production") {
      console.error("Bale onboarding handler failed:", err);
    }
  }

  try {
    await forwardCustomerMessageToSupport({
      chatId: String(message.chat.id),
      senderName: userLabel(message.from),
      text,
    });
  } catch (err) {
    if (config.nodeEnv !== "production") {
      console.error("Bale support forward failed:", err);
    }
  }

  return true;
}

export async function processBaleWebhookBody(body: unknown): Promise<boolean> {
  if (!body || typeof body !== "object") {
    return false;
  }
  const update = body as BaleUpdate;
  if (!update.update_id && !update.message) {
    return false;
  }
  return processBaleUpdate(update);
}

export async function syncBaleMessenger(publicBaseUrl = ""): Promise<{
  users: import("./bale-users").BaleUserSyncResult;
  webhook: BaleWebhookStatus;
}> {
  const users = await syncBaleUsersFromMessages();
  const webhook = await getBaleWebhookStatus(publicBaseUrl);
  return { users, webhook };
}

export async function sendBaleMessage(input: {
  chatId: string;
  text: string;
  replyMarkup?: BaleReplyMarkup;
  sentBy?: { id?: string; fullName?: string } | null;
}): Promise<BaleMessageView> {
  const chatId = String(input.chatId || "").trim();
  const text = String(input.text || "").trim();

  if (!chatId) {
    throw new BaleApiError("شناسه گفتگو الزامی است.");
  }

  if (!text) {
    throw new BaleApiError("متن پیام الزامی است.");
  }

  try {
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      text,
    };
    appendReplyMarkup(payload, input.replyMarkup);
    const result = await baleRequest<BaleMessagePayload>("sendMessage", payload);

    const doc = await BaleMessage.create({
      direction: "out",
      chatId: String(result.chat.id),
      chatTitle: chatLabel(result.chat),
      senderName: input.sentBy?.fullName || "پنل",
      text: result.text || text,
      baleMessageId: result.message_id,
      status: "sent",
      sentById: String(input.sentBy?.id || ""),
      sentByName: String(input.sentBy?.fullName || ""),
    });

    return serializeBaleMessage(doc.toObject());
  } catch (err) {
    const doc = await BaleMessage.create({
      direction: "out",
      chatId,
      chatTitle: "",
      senderName: input.sentBy?.fullName || "پنل",
      text,
      status: "failed",
      error: err instanceof Error ? err.message : "ارسال پیام انجام نشد.",
      sentById: String(input.sentBy?.id || ""),
      sentByName: String(input.sentBy?.fullName || ""),
    });
    throw new BaleSendError(
      err instanceof Error ? err.message : "ارسال پیام انجام نشد.",
      serializeBaleMessage(doc.toObject())
    );
  }
}

export async function listBaleMessagesPaged(query: BaleMessageQuery = {}): Promise<BaleMessagesPage> {
  const parsed = parseBaleMessageQuery({
    direction: query.direction,
    status: query.status,
    chatId: query.chatId,
    q: query.q,
    hideCommands: query.hideCommands,
    page: query.page,
    limit: query.limit,
  });
  const filter = buildBaleMessageFilter(parsed);
  const skip = (parsed.page - 1) * parsed.limit;

  const [total, rows] = await Promise.all([
    BaleMessage.countDocuments(filter),
    BaleMessage.find(filter).sort({ createdAt: -1 }).skip(skip).limit(parsed.limit).lean(),
  ]);

  const incomingChatIds = rows.filter((row) => row.direction !== "out").map((row) => String(row.chatId || ""));
  const usersByChat = await findBaleUsersByChatIds(incomingChatIds);
  const userLookup = new Map<string, { displayName: string; phoneNumber: string }>();
  for (const [chatId, user] of usersByChat) {
    userLookup.set(chatId, { displayName: user.displayName, phoneNumber: user.phoneNumber });
  }

  return {
    messages: rows.map((row) => serializeBaleMessage(row, userLookup)),
    total,
    page: parsed.page,
    limit: parsed.limit,
    pageCount: Math.max(1, Math.ceil(total / parsed.limit) || 1),
  };
}

export async function listBaleMessages(limit = 50): Promise<BaleMessageView[]> {
  const page = await listBaleMessagesPaged({ limit, page: 1 });
  return page.messages;
}

export async function notifyExpertPurchaseRequest(input: {
  ownerId: string;
  customerName: string;
  title: string;
  items: Array<{ title: string; quantity: number; code?: string }>;
  note: string;
  dealId: string;
  requestId: string;
  attachments?: PurchaseAttachment[];
}): Promise<boolean> {
  if (!(await isBaleConfigured())) {
    return false;
  }

  const chatId = await findExpertBaleChatIdByOwnerId(input.ownerId);
  if (!chatId) {
    return false;
  }

  const lines = input.items.map((item) => {
    const code = item.code ? ` (${item.code})` : "";
    return `- ${item.title}${code} × ${Number(item.quantity || 0).toLocaleString("fa-IR")}`;
  });

  const didarUrl = buildDidarDealUrl(input.dealId);
  const attachments = Array.isArray(input.attachments) ? input.attachments : [];
  const sentBy = { fullName: "سیستم" };

  const parts = [
    "🔔 ** درخواست خرید جدید **",
    "",
    `مشتری: ${input.customerName}`,
    input.title,
    "",
    "محصولات:",
    ...(lines.length ? lines : ["- موردی انتخاب نشده"]),
  ];

  if (input.note.trim()) {
    parts.push("", "یادداشت مشتری:", input.note.trim());
  }

  const text = parts.join("\n").slice(0, 4096);
  const replyMarkup = buildDidarReplyMarkup(didarUrl);
  const attachment = attachments[0];

  try {
    if (attachment) {
      const buffer = await readPurchaseFile(input.requestId, attachment.storedName);
      if (isImageMime(attachment.mime)) {
        await sendBalePhoto({
          chatId,
          buffer,
          filename: attachment.originalName,
          mime: attachment.mime,
          caption: text,
          replyMarkup,
          sentBy,
        });
      } else {
        await sendBaleDocument({
          chatId,
          buffer,
          filename: attachment.originalName,
          mime: attachment.mime || "application/pdf",
          caption: text,
          replyMarkup,
          sentBy,
        });
      }
      return true;
    }

    await sendBaleMessage({ chatId, text, replyMarkup, sentBy });
    return true;
  } catch {
    return false;
  }
}

export { listBaleUsersPaged, parseBaleUserQuery, syncBaleUsersFromMessages, type BaleUserView, type BaleUsersPage, type BaleUserSyncResult } from "./bale-users";
