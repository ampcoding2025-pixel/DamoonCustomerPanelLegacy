import crypto from "crypto";
import type { Request } from "express";
import config from "../config";
import { ToEnglishDigits } from "./password";

const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
const CAPTCHA_LENGTH = 6;
const CAPTCHA_TTL_MS = 2 * 60 * 1000;
const MAX_FAILS = 6;
const LOCK_MS = 10 * 60 * 1000;

interface CaptchaPayload {
  image: string;
  hash: string;
  expiresAt: number;
}

function randomInt(max: number): number {
  return crypto.randomInt(0, max);
}

function randomText(): string {
  const bytes = crypto.randomBytes(CAPTCHA_LENGTH);
  let text = "";
  for (const byte of bytes) {
    text += CHARSET[byte % CHARSET.length];
  }
  return text;
}

function normalizeCaptcha(text: string): string {
  return ToEnglishDigits(text).replace(/\s+/g, "").trim().toLocaleUpperCase("en-US");
}

/** HMAC hash of captcha text so the answer is never stored in session. */
function hashCaptcha(text: string): string {
  return crypto.createHmac("sha256", config.sessionSecret).update(normalizeCaptcha(text)).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) {
    return false;
  }
  return crypto.timingSafeEqual(left, right);
}

function createCaptchaSvg(text: string): string {
  const width = 360;
  const height = 96;
  const chars = [...text];
  const glyphs = chars
    .map((char, index) => {
      const x = 56 + index * 48 + randomInt(8) - 4;
      const y = 58 + randomInt(10) - 5;
      const rotate = randomInt(36) - 18;
      const size = 30 + randomInt(8);
      const fill = `hsl(220, ${48 + randomInt(20)}%, ${22 + randomInt(16)}%)`;
      return `<text x="${x}" y="${y}" font-size="${size}" font-family="Georgia, serif" font-weight="700" fill="${fill}" transform="rotate(${rotate} ${x} ${y})">${char}</text>`;
    })
    .join("");

  const lines = Array.from({ length: 8 }, () => {
    const x1 = randomInt(width);
    const y1 = randomInt(height);
    const x2 = randomInt(width);
    const y2 = randomInt(height);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(17,24,39,0.28)" stroke-width="${1 + randomInt(2)}" />`;
  }).join("");

  const dots = Array.from({ length: 28 }, () => {
    const cx = randomInt(width);
    const cy = randomInt(height);
    return `<circle cx="${cx}" cy="${cy}" r="${1 + randomInt(2)}" fill="rgba(55,65,81,0.45)" />`;
  }).join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="captcha">
  <rect width="100%" height="100%" fill="#e8eef8"/>
  ${lines}
  ${dots}
  ${glyphs}
</svg>`;
}

function createCaptcha(): CaptchaPayload {
  const text = randomText();
  const svg = createCaptchaSvg(text);
  const image = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

  return {
    image,
    hash: hashCaptcha(text),
    expiresAt: Date.now() + CAPTCHA_TTL_MS,
  };
}

function storeCaptcha(req: Request, captcha: CaptchaPayload): void {
  req.session.captcha = {
    hash: captcha.hash,
    expiresAt: captcha.expiresAt,
  };
}

/** Validates and consumes a one-time captcha answer from the session. */
export function ConsumeCaptcha(req: Request, input: string): boolean {
  const stored = req.session.captcha;
  delete req.session.captcha;

  if (!stored?.hash || !stored.expiresAt || Date.now() > stored.expiresAt) {
    return false;
  }

  return safeEqual(stored.hash, hashCaptcha(input || ""));
}

/** True when repeated auth failures have triggered a temporary lockout. */
export function IsAuthLocked(req: Request): boolean {
  const until = req.session.authLockUntil || 0;
  return Date.now() < until;
}

/** Increments failed auth attempts and locks the session after MAX_FAILS. */
export function RegisterAuthFailure(req: Request): void {
  const fails = Number(req.session.authFails || 0) + 1;
  req.session.authFails = fails;

  if (fails >= MAX_FAILS) {
    req.session.authLockUntil = Date.now() + LOCK_MS;
    req.session.authFails = 0;
  }
}

/** Clears auth failure counters after a successful login. */
export function ClearAuthFailures(req: Request): void {
  delete req.session.authFails;
  delete req.session.authLockUntil;
}

/** Creates a captcha, stores its hash in session, and returns the image data URL. */
export function AttachCaptcha(req: Request): string {
  const captcha = createCaptcha();
  storeCaptcha(req, captcha);
  return captcha.image;
}
