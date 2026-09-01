import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import multer from "multer";
import { HttpError } from "./http-error";

export const PURCHASE_FILE_LIMIT = 1;
export const PURCHASE_FILE_MAX_BYTES = 5 * 1024 * 1024;

export const PURCHASE_FILE_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export type PurchaseAttachment = {
  id: string;
  originalName: string;
  mime: string;
  size: number;
  storedName: string;
  token: string;
};

const STORAGE_ROOT = path.join(process.cwd(), "storage", "purchase-requests");

function extensionFor(mime: string, originalName: string): string {
  const fromName = path.extname(originalName).toLowerCase();
  if (fromName === ".jpg" || fromName === ".jpeg" || fromName === ".png" || fromName === ".webp" || fromName === ".pdf") {
    return fromName;
  }
  if (mime === "image/jpeg") {
    return ".jpg";
  }
  if (mime === "image/png") {
    return ".png";
  }
  if (mime === "image/webp") {
    return ".webp";
  }
  if (mime === "application/pdf") {
    return ".pdf";
  }
  return "";
}

function safeOriginalName(value: string): string {
  const base = path.basename(String(value || "").replace(/\\/g, "/")).trim() || "file";
  return base.slice(0, 120);
}

function mimeFromName(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") {
    return "image/jpeg";
  }
  if (ext === ".png") {
    return "image/png";
  }
  if (ext === ".webp") {
    return "image/webp";
  }
  if (ext === ".pdf") {
    return "application/pdf";
  }
  return "";
}

function resolvePurchaseMime(file: { mimetype?: string; originalname?: string }): string {
  const mime = String(file.mimetype || "").toLowerCase();
  if (PURCHASE_FILE_MIME.has(mime)) {
    return mime;
  }
  return mimeFromName(String(file.originalname || ""));
}

export function assertPurchaseFile(file: { mimetype?: string; size?: number; originalname?: string }): void {
  const mime = resolvePurchaseMime(file);
  if (!PURCHASE_FILE_MIME.has(mime)) {
    throw new HttpError("فقط یک تصویر (JPEG, JPG, PNG, WEBP) یا PDF مجاز است.", 400);
  }
  if (Number(file.size) > PURCHASE_FILE_MAX_BYTES) {
    throw new HttpError("حجم هر فایل حداکثر ۵ مگابایت است.", 400);
  }
}

export function requestStorageDir(requestId: string): string {
  return path.join(STORAGE_ROOT, String(requestId || "").replace(/[^a-f0-9]/gi, ""));
}

export const purchaseFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: PURCHASE_FILE_MAX_BYTES, files: PURCHASE_FILE_LIMIT },
  fileFilter: (_req, file, cb) => {
    if (!PURCHASE_FILE_MIME.has(resolvePurchaseMime(file))) {
      cb(new Error("فقط یک تصویر (JPEG, JPG, PNG, WEBP) یا PDF مجاز است."));
      return;
    }
    cb(null, true);
  },
});

export async function savePurchaseFiles(requestId: string, files: Array<{ buffer: Buffer; mimetype: string; size: number; originalname: string }>): Promise<PurchaseAttachment[]> {
  const id = String(requestId || "").trim();
  if (!id) {
    throw new HttpError("شناسه درخواست برای ذخیره فایل پیدا نشد.", 500);
  }
  if (files.length > PURCHASE_FILE_LIMIT) {
    throw new HttpError("فقط یک فایل می‌توانید پیوست کنید.", 400);
  }

  const dir = requestStorageDir(id);
  await fs.mkdir(dir, { recursive: true });
  const saved: PurchaseAttachment[] = [];

  for (const file of files) {
    assertPurchaseFile(file);
    const attachmentId = crypto.randomBytes(12).toString("hex");
    const storedName = `${attachmentId}${extensionFor(file.mimetype, file.originalname)}`;
    await fs.writeFile(path.join(dir, storedName), file.buffer);
    saved.push({
      id: attachmentId,
      originalName: safeOriginalName(file.originalname),
      mime: file.mimetype,
      size: file.size,
      storedName,
      token: crypto.randomBytes(16).toString("hex"),
    });
  }

  return saved;
}

export async function readPurchaseFile(requestId: string, storedName: string): Promise<Buffer> {
  const dir = requestStorageDir(requestId);
  const name = path.basename(String(storedName || ""));
  if (!name || name !== storedName) {
    throw new HttpError("فایل پیدا نشد.", 404);
  }
  try {
    return await fs.readFile(path.join(dir, name));
  } catch {
    throw new HttpError("فایل پیدا نشد.", 404);
  }
}

export function purchaseAttachmentPublicPath(requestId: string, file: Pick<PurchaseAttachment, "id" | "token">): string {
  return `/deal-files/${encodeURIComponent(String(requestId))}/${encodeURIComponent(file.id)}/${encodeURIComponent(file.token)}`;
}

export function purchaseAttachmentPublicUrl(baseUrl: string, requestId: string, file: Pick<PurchaseAttachment, "id" | "token">): string {
  const root = String(baseUrl || "").trim().replace(/\/$/, "");
  return `${root}${purchaseAttachmentPublicPath(requestId, file)}`;
}

export function formatPurchaseAttachmentsForDidar(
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
    const url = purchaseAttachmentPublicUrl(root, requestId, file);
    return `- ${file.originalName}: ${url}`;
  });
  return `\nپیوست‌های مشتری (${attachments.length}):\n${lines.join("\n")}`;
}

export function purchaseAttachmentSummaryUrls(attachments: PurchaseAttachment[], baseUrl: string, requestId: string): string {
  const root = String(baseUrl || "").trim().replace(/\/$/, "");
  if (!root || !attachments.length) {
    return "";
  }
  return attachments
    .map((file) => purchaseAttachmentPublicUrl(root, requestId, file))
    .join("\n")
    .slice(0, 500);
}
