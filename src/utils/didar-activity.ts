import { getDidarApiKey } from "./settings";
import { DIDAR_EMPTY_GUID, didarList, isUsableDidarId } from "./didar";
import { HttpError } from "./http-error";

const DIDAR_API_BASE = "https://app.didar.me/api";
const FETCH_TIMEOUT_MS = 25000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitizeDidarText(value: unknown): string {
  return String(value || "").replace(/apikey=[^&\s'"]+/gi, "apikey=***");
}

function didarErrorMessage(payload: unknown, status: number): string {
  if (isRecord(payload)) {
    for (const key of ["Message", "message", "Error", "error", "Description"]) {
      const value = payload[key];
      if (typeof value === "string" && value.trim()) {
        return sanitizeDidarText(value.trim());
      }
    }
    const response = payload.Response;
    if (isRecord(response)) {
      for (const key of ["Message", "Error"]) {
        const value = response[key];
        if (typeof value === "string" && value.trim()) {
          return sanitizeDidarText(value.trim());
        }
      }
    }
  }
  return `پاسخ نامعتبر از دیدار (${status}).`;
}

async function requireDidarApiKey(): Promise<string> {
  const apiKey = await getDidarApiKey();
  if (!apiKey) {
    throw new HttpError("ابتدا کلید API دیدار را ذخیره کنید.", 400);
  }
  return apiKey;
}

function unpackActivityId(payload: unknown): string {
  if (typeof payload === "string" && payload.trim()) {
    return payload.trim();
  }
  if (!isRecord(payload)) {
    return "";
  }

  if (typeof payload.Response === "string" && payload.Response.trim()) {
    return payload.Response.trim();
  }

  const response = payload.Response;
  if (isRecord(response)) {
    const activity = isRecord(response.Activity) ? response.Activity : response;
    const id = isUsableDidarId(activity.Id ?? activity.id ?? response.Id ?? response.id);
    if (id) {
      return id;
    }
  }

  const activity = isRecord(payload.Activity) ? payload.Activity : payload;
  return isUsableDidarId(activity.Id ?? activity.id);
}

async function parseDidarResponse(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(didarErrorMessage(null, res.status), 502);
  }
}

function assertDidarOk(res: Response, payload: unknown): void {
  if (!res.ok || (isRecord(payload) && payload.Success === false)) {
    throw new HttpError(didarErrorMessage(payload, res.status), 502);
  }
}

async function requestDidarJson(apiKey: string, path: string, body: unknown, timeoutMs = FETCH_TIMEOUT_MS): Promise<unknown> {
  const url = new URL(`${DIDAR_API_BASE}/${String(path).replace(/^\//, "")}`);
  url.searchParams.set("apikey", apiKey);

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new HttpError("اتصال به دیدار برقرار نشد.", 502);
  }

  const payload = await parseDidarResponse(res);
  assertDidarOk(res, payload);
  return payload;
}

async function requestDidarMultipart(apiKey: string, path: string, formData: FormData, timeoutMs = FETCH_TIMEOUT_MS): Promise<unknown> {
  const url = new URL(`${DIDAR_API_BASE}/${String(path).replace(/^\//, "")}`);
  url.searchParams.set("apikey", apiKey);

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: formData,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new HttpError("اتصال به دیدار برقرار نشد.", 502);
  }

  const payload = await parseDidarResponse(res);
  assertDidarOk(res, payload);
  return payload;
}

export type DidarActivityFile = {
  buffer: Buffer;
  filename: string;
  mime: string;
};

export type SaveDidarDealNoteInput = {
  dealId: string;
  ownerId: string;
  contactId: string;
  title?: string;
  resultNote: string;
};

const BLOCKED_ACTIVITY_TYPE = /اتوماسیون|automation|تست/i;
const PREFERRED_NOTE_ACTIVITY_TYPE = /یادداشت|note|memo/i;

let noteActivityTypeCache: string | undefined;

async function resolveNoteActivityTypeId(): Promise<string> {
  if (noteActivityTypeCache !== undefined) {
    return noteActivityTypeCache || DIDAR_EMPTY_GUID;
  }

  try {
    const types = await didarList("activity/GetActivityType");
    const candidates = types
      .map((row) => ({
        id: isUsableDidarId(row.Id ?? row.id),
        title: String(row.Title ?? row.Name ?? "").trim(),
      }))
      .filter((item): item is { id: string; title: string } => Boolean(item.id));

    const usable = candidates.filter((item) => !BLOCKED_ACTIVITY_TYPE.test(item.title));
    const picked =
      usable.find((item) => PREFERRED_NOTE_ACTIVITY_TYPE.test(item.title)) ||
      usable[0] ||
      candidates[0];

    noteActivityTypeCache = picked?.id || "";
  } catch {
    noteActivityTypeCache = "";
  }

  return noteActivityTypeCache || DIDAR_EMPTY_GUID;
}

export async function saveDidarDealNote(input: SaveDidarDealNoteInput): Promise<{ id: string }> {
  const dealId = isUsableDidarId(input.dealId);
  const ownerId = isUsableDidarId(input.ownerId);
  const contactId = isUsableDidarId(input.contactId);
  if (!dealId || !ownerId || !contactId) {
    throw new HttpError("اطلاعات یادداشت معامله در دیدار ناقص است.", 400);
  }

  const apiKey = await requireDidarApiKey();
  const activityTypeId = await resolveNoteActivityTypeId();
  const now = new Date().toISOString();
  const body = {
    Activity: {
      ActivityTypeId: activityTypeId,
      Title: String(input.title || "یادداشت").trim() || "یادداشت",
      Duration: 0,
      OwnerId: ownerId,
      ResultNote: String(input.resultNote || "").trim() || "پیوست‌های ارسالی مشتری",
      Note: "",
      IsDone: true,
      DueDate: now,
      DoneDate: now,
      DueDateType: "NoTime",
      DoneDateType: "NoTime",
      RecurrenceEndDate: now,
      DealId: dealId,
      RecurrenceType: "OneTime",
      RecurrenceData: 1,
      ContactIds: [contactId],
    },
    NewAttachments: [],
    SetDone: false,
  };

  const paths = ["activity/save", "Activity/Save"];
  let lastError: unknown;
  for (const path of paths) {
    try {
      const payload = await requestDidarJson(apiKey, path, body);
      const id = unpackActivityId(payload);
      if (!id) {
        throw new HttpError("دیدار شناسه یادداشت را برنگرداند.", 502);
      }
      return { id };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new HttpError("ثبت یادداشت در دیدار انجام نشد.", 502);
}

export async function attachDidarActivityFiles(activityId: string, files: DidarActivityFile[]): Promise<void> {
  const id = isUsableDidarId(activityId);
  if (!id || !files.length) {
    return;
  }

  const apiKey = await requireDidarApiKey();
  const formData = new FormData();
  formData.set("activityId", id);
  for (const file of files) {
    const name = String(file.filename || "attachment").trim() || "attachment";
    const bytes = Uint8Array.from(file.buffer);
    formData.append("uploads", new Blob([bytes], { type: file.mime || "application/octet-stream" }), name);
  }

  const paths = ["activity/AttachFilesToActivity", "Activity/AttachFilesToActivity"];
  let lastError: unknown;
  for (const path of paths) {
    try {
      await requestDidarMultipart(apiKey, path, formData);
      return;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new HttpError("پیوست فایل به یادداشت دیدار انجام نشد.", 502);
}

export async function addDidarDealNoteWithFiles(
  input: SaveDidarDealNoteInput,
  files: DidarActivityFile[]
): Promise<{ id: string; attached: number }> {
  const note = await saveDidarDealNote(input);
  if (files.length) {
    await attachDidarActivityFiles(note.id, files);
  }
  return { id: note.id, attached: files.length };
}
