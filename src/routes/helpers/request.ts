import type { Request, Response } from "express";
import config from "../../config";
import { ResolvePublicBaseUrl } from "../../utils/network";
import { DevUrlScheme } from "../../utils/dev-tls";
import { ToEnglishDigits } from "../../utils/password";
import { ReadPurchaseFile, type PurchaseAttachment } from "../../utils/purchase-files";

/** Normalizes a login identifier (email/username) to lowercase English digits. */
export function LoginIdentifier(raw: unknown): string {
  return ToEnglishDigits(String(raw || "")).trim().toLowerCase();
}

/** Resolves the public base URL for panel links and file attachments. */
export function PanelBaseUrl(req: Request): string {
  return ResolvePublicBaseUrl(req, config.publicUrl, config.port, DevUrlScheme(config.devHttps));
}

/** Streams a purchase attachment file to the response. */
export async function SendPurchaseAttachment(
  res: Response,
  requestId: string,
  file: Pick<PurchaseAttachment, "storedName" | "mime" | "originalName">
): Promise<void> {
  const buffer = await ReadPurchaseFile(requestId, file.storedName);
  const mime = String(file.mime || "application/octet-stream");
  const filename = encodeURIComponent(String(file.originalName || "file"));
  res.setHeader("Content-Type", mime);
  res.setHeader("Content-Length", String(buffer.length));
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.setHeader("Content-Disposition", `${mime.startsWith("image/") ? "inline" : "attachment"}; filename*=UTF-8''${filename}`);
  res.end(buffer);
}

/** Parses and validates an HTTP(S) URL, stripping trailing slashes. Empty string returns "". */
export function ParseHttpUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** Promise-based sleep for polling loops. */
export function SleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
