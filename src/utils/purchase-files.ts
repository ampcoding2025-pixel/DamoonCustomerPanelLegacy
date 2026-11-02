import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import multer from "multer";
import { HttpError } from "./http-error";

export const PURCHASE_FILE_LIMIT = 5;
export const PURCHASE_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const PURCHASE_FILE_TYPES_LABEL = "JPG، JPEG، PNG یا PDF";
/** For <input accept>; the server re-checks extension, declared type and file signature. */
export const PURCHASE_FILE_ACCEPT = ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf";

/** Allowed extensions and the only MIME type each may carry. */
const PURCHASE_FILE_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
};

export const PURCHASE_FILE_MIME = new Set(Object.values(PURCHASE_FILE_EXT));

const FILE_TYPE_ERROR = `فقط فایل ${PURCHASE_FILE_TYPES_LABEL} مجاز است.`;

export type PurchaseAttachment = {
  id: string;
  originalName: string;
  mime: string;
  size: number;
  storedName: string;
  token: string;
};

const STORAGE_ROOT = path.join(process.cwd(), "storage", "purchase-requests");

function safeOriginalName(value: string): string {
  const base = path.basename(String(value || "").replace(/\\/g, "/")).trim() || "file";
  return base.slice(0, 120);
}

/** MIME for an allowed file, or "" — the extension must be allowed and the declared type must agree with it. */
export function ResolvePurchaseMime(file: { mimetype?: string; originalname?: string }): string {
  const mime = PURCHASE_FILE_EXT[path.extname(String(file.originalname || "")).toLowerCase()] || "";
  const declared = String(file.mimetype || "").toLowerCase().replace("image/jpg", "image/jpeg");
  if (!mime || (declared && declared !== "application/octet-stream" && declared !== mime)) {
    return "";
  }
  return mime;
}

/** True when the bytes really are the claimed type (JPEG FF D8 FF, PNG 89 50 4E 47, PDF %PDF-). */
export function MatchesFileSignature(buffer: Buffer, mime: string): boolean {
  const head = buffer.subarray(0, 5);
  if (mime === "image/jpeg") return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  if (mime === "image/png") return head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (mime === "application/pdf") return head.toString("latin1") === "%PDF-";
  return false;
}

export function AssertPurchaseFile(file: { mimetype?: string; size?: number; originalname?: string; buffer?: Buffer }): string {
  const mime = ResolvePurchaseMime(file);
  if (!mime || (file.buffer && !MatchesFileSignature(file.buffer, mime))) {
    throw new HttpError(FILE_TYPE_ERROR, 400);
  }
  if (Number(file.size) > PURCHASE_FILE_MAX_BYTES) {
    throw new HttpError("حجم هر فایل حداکثر ۵ مگابایت است.", 400);
  }
  return mime;
}

export function RequestStorageDir(requestId: string): string {
  return path.join(STORAGE_ROOT, String(requestId || "").replace(/[^a-f0-9]/gi, ""));
}

export const PurchaseFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: PURCHASE_FILE_MAX_BYTES, files: PURCHASE_FILE_LIMIT },
  fileFilter: (_req, file, cb) => {
    if (!ResolvePurchaseMime(file)) {
      cb(new HttpError(FILE_TYPE_ERROR, 400));
      return;
    }
    cb(null, true);
  },
});

export async function SavePurchaseFiles(requestId: string, files: Array<{ buffer: Buffer; mimetype: string; size: number; originalname: string }>): Promise<PurchaseAttachment[]> {
  const id = String(requestId || "").trim();
  if (!id) {
    throw new HttpError("شناسه درخواست برای ذخیره فایل یافت نشد.", 500);
  }
  if (files.length > PURCHASE_FILE_LIMIT) {
    throw new HttpError(`حداکثر ${PURCHASE_FILE_LIMIT.toLocaleString("fa-IR")} فایل می‌توانید پیوست کنید.`, 400);
  }
  // Validate every file before writing any, so a bad file never leaves a half-saved request.
  const mimes = files.map((file) => AssertPurchaseFile(file));

  const dir = RequestStorageDir(id);
  await fs.mkdir(dir, { recursive: true });
  const saved: PurchaseAttachment[] = [];

  for (const [index, file] of files.entries()) {
    const mime = mimes[index];
    const attachmentId = crypto.randomBytes(12).toString("hex");
    const storedName = `${attachmentId}${mime === "application/pdf" ? ".pdf" : mime === "image/png" ? ".png" : ".jpg"}`;
    await fs.writeFile(path.join(dir, storedName), file.buffer);
    saved.push({
      id: attachmentId,
      originalName: safeOriginalName(file.originalname),
      mime,
      size: file.size,
      storedName,
      token: crypto.randomBytes(16).toString("hex"),
    });
  }

  return saved;
}

export async function ReadPurchaseFile(requestId: string, storedName: string): Promise<Buffer> {
  const dir = RequestStorageDir(requestId);
  const name = path.basename(String(storedName || ""));
  if (!name || name !== storedName) {
    throw new HttpError("فایل یافت نشد.", 404);
  }
  try {
    return await fs.readFile(path.join(dir, name));
  } catch {
    throw new HttpError("فایل یافت نشد.", 404);
  }
}

export function PurchaseAttachmentPublicPath(requestId: string, file: Pick<PurchaseAttachment, "id" | "token">): string {
  return `/deal-files/${encodeURIComponent(String(requestId))}/${encodeURIComponent(file.id)}/${encodeURIComponent(file.token)}`;
}

export function PurchaseAttachmentPublicUrl(baseUrl: string, requestId: string, file: Pick<PurchaseAttachment, "id" | "token">): string {
  const root = String(baseUrl || "").trim().replace(/\/$/, "");
  return `${root}${PurchaseAttachmentPublicPath(requestId, file)}`;
}

export function FormatPurchaseAttachmentsForDidar(
  attachments: PurchaseAttachment[],
  baseUrl: string,
  requestId: string
): string {
  if (!attachments.length) {
    return "";
  }
  const root = String(baseUrl || "").trim().replace(/\/$/, "");
  if (!root) {
    return `\nپیوست‌های مشتری (${attachments.length} فایل) — آدرس پنل در PUBLIC_URL تنظیم نشده است.`;
  }
  const lines = attachments.map((file) => {
    const url = PurchaseAttachmentPublicUrl(root, requestId, file);
    return `- ${file.originalName}: ${url}`;
  });
  return `\nپیوست‌های مشتری (${attachments.length}):\n${lines.join("\n")}`;
}

export function PurchaseAttachmentSummaryUrls(attachments: PurchaseAttachment[], baseUrl: string, requestId: string): string {
  const root = String(baseUrl || "").trim().replace(/\/$/, "");
  if (!root || !attachments.length) {
    return "";
  }
  return attachments
    .map((file) => PurchaseAttachmentPublicUrl(root, requestId, file))
    .join("\n")
    .slice(0, 500);
}
