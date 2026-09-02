import type {
  DidarActivityFile,
  DidarActivityResult,
  DidarActivityWithFilesResult,
  SaveDidarDealNoteInput,
} from "@/types/didar";
import { DidarEmptyGuid, DidarList, IsUsableDidarId } from "../../utils/didar";
import { GetDidarApiKey } from "../../utils/settings";
import { HttpError } from "../../utils/http-error";
import {
  PostDidarJsonWithFallback,
  PostDidarMultipartWithFallback,
  UnpackActivityId,
} from "./DidarHttp";

/** Activity types that must not be used for customer notes. */
const BLOCKED = /اتوماسیون|automation|تست/i;

/** Preferred activity type titles for plain notes. */
const PREFERRED = /یادداشت|note|memo/i;

/** Cached note activity type id (per process). */
let cached: string | undefined;

/** Loads and validates the Didar API key from panel settings. */
async function RequireKey(): Promise<string> {
  const key = await GetDidarApiKey();
  if (!key) {
    throw new HttpError("ابتدا کلید API دیدار را ذخیره کنید.", 400);
  }
  return key;
}

/** Resolves a note-friendly activity type, avoiding automation test types. */
async function ResolveNoteTypeId(): Promise<string> {
  if (cached !== undefined) {
    return cached || DidarEmptyGuid;
  }

  try {
    const rows = await DidarList("activity/GetActivityType");
    const list = rows
      .map((row) => ({
        id: IsUsableDidarId(row.Id ?? row.id),
        title: String(row.Title ?? row.Name ?? "").trim(),
      }))
      .filter((item): item is { id: string; title: string } => Boolean(item.id));

    const allowed = list.filter((item) => !BLOCKED.test(item.title));
    const pick =
      allowed.find((item) => PREFERRED.test(item.title)) || allowed[0] || list[0];

    cached = pick?.id || "";
  } catch {
    cached = "";
  }

  return cached || DidarEmptyGuid;
}

/** Builds the Activity payload expected by Didar activity/save. */
function BuildNoteBody(input: SaveDidarDealNoteInput, typeid: string): Record<string, unknown> {
  const deal = IsUsableDidarId(input.dealId);
  const owner = IsUsableDidarId(input.ownerId);
  const contact = IsUsableDidarId(input.contactId);
  if (!deal || !owner || !contact) {
    throw new HttpError("اطلاعات یادداشت معامله در دیدار ناقص است.", 400);
  }

  const now = new Date().toISOString();
  return {
    Activity: {
      ActivityTypeId: typeid,
      Title: String(input.title || "یادداشت").trim() || "یادداشت",
      Duration: 0,
      OwnerId: owner,
      ResultNote: String(input.resultNote || "").trim() || "پیوست‌های ارسالی مشتری",
      Note: "",
      IsDone: true,
      DueDate: now,
      DoneDate: now,
      DueDateType: "NoTime",
      DoneDateType: "NoTime",
      RecurrenceEndDate: now,
      DealId: deal,
      RecurrenceType: "OneTime",
      RecurrenceData: 1,
      ContactIds: [contact],
    },
    NewAttachments: [],
    SetDone: false,
  };
}

/** Creates a completed note activity on a Didar deal. */
export async function SaveDidarDealNote(input: SaveDidarDealNoteInput): Promise<DidarActivityResult> {
  const key = await RequireKey();
  const typeid = await ResolveNoteTypeId();
  const body = BuildNoteBody(input, typeid);
  const payload = await PostDidarJsonWithFallback(key, ["activity/save", "Activity/Save"], body);
  const id = UnpackActivityId(payload, IsUsableDidarId);

  if (!id) {
    throw new HttpError("دیدار شناسه یادداشت را برنگرداند.", 502);
  }

  return { id };
}

/** Uploads files and links them to an existing Didar activity. */
export async function AttachDidarActivityFiles(activityId: string, files: DidarActivityFile[]): Promise<void> {
  const id = IsUsableDidarId(activityId);
  if (!id || !files.length) {
    return;
  }

  const key = await RequireKey();
  const form = new FormData();
  form.set("activityId", id);

  for (const file of files) {
    const name = String(file.filename || "attachment").trim() || "attachment";
    const bytes = Uint8Array.from(file.buffer);
    form.append("uploads", new Blob([bytes], { type: file.mime || "application/octet-stream" }), name);
  }

  await PostDidarMultipartWithFallback(key, ["activity/AttachFilesToActivity", "Activity/AttachFilesToActivity"], form);
}

/** Saves a deal note and attaches optional files in one flow. */
export async function AddDidarDealNoteWithFiles(
  input: SaveDidarDealNoteInput,
  files: DidarActivityFile[]
): Promise<DidarActivityWithFilesResult> {
  const note = await SaveDidarDealNote(input);
  if (files.length) {
    await AttachDidarActivityFiles(note.id, files);
  }
  return { id: note.id, attached: files.length };
}

/** Resets cached activity type (useful after settings change in tests). */
export function ResetNoteTypeCache(): void {
  cached = undefined;
}

export type { DidarActivityFile, SaveDidarDealNoteInput } from "@/types/didar";
