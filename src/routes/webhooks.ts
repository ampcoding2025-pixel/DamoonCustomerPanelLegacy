import { Router, type Request } from "express";
import config from "../config";
import AsyncHandler from "../middleware/asyncHandler";
import { ProcessDidarPreInvoiceWebhook } from "../utils/didar-pre-invoice-webhook";
import {
  ExtractWebhookExternalId,
  RecordWebhookLog,
  WebhookLogContextFromRequest,
} from "../utils/webhook-log";
import { ProcessBaleWebhookBody, VerifyBaleWebhookSecret } from "../utils/bale";

const router = Router();

/** Reads Didar webhook secret from query or header. */
function DidarWebhookSecretFromRequest(req: Request): string {
  const header =
    String(req.headers["x-didar-webhook-secret"] || req.headers["x-webhook-secret"] || "").trim() ||
    String(req.headers.authorization || "")
      .replace(/^Bearer\s+/i, "")
      .trim();
  const query = String(req.query.secret || "").trim();
  return header || query;
}

/**
 * Validates Didar webhook credentials.
 * - Production: DIDAR_WEBHOOK_SECRET must be set and match.
 * - Development: if secret configured, it must match; if unset, allow with authOk=false (local testing).
 */
function VerifyDidarWebhookAuth(req: Request): { ok: boolean; authOk: boolean; reason: string } {
  const expected = config.didarWebhookSecret;
  const received = DidarWebhookSecretFromRequest(req);

  if (!expected) {
    if (config.isProduction) {
      return { ok: false, authOk: false, reason: "DIDAR_WEBHOOK_SECRET is not configured." };
    }
    return { ok: true, authOk: false, reason: "DIDAR_WEBHOOK_SECRET unset (dev allow)." };
  }

  if (!received || received !== expected) {
    return { ok: false, authOk: false, reason: "Invalid Didar webhook secret." };
  }

  return { ok: true, authOk: true, reason: "" };
}

router.post(
  "/webhooks/didar/pre-invoice",
  AsyncHandler(async (req, res) => {
    const started = Date.now();
    const ctx = WebhookLogContextFromRequest(req);
    const externalId = ExtractWebhookExternalId("didar", req.body);
    const auth = VerifyDidarWebhookAuth(req);

    if (!auth.ok) {
      await RecordWebhookLog({
        source: "didar",
        route: ctx.route,
        method: ctx.method,
        status: "failed",
        httpStatus: 401,
        authOk: false,
        externalId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        query: ctx.query,
        headers: ctx.headers,
        payload: ctx.payload,
        error: auth.reason || "Unauthorized",
        durationMs: Date.now() - started,
      }).catch(() => undefined);

      res.status(401).json({ ok: false, message: "Unauthorized webhook." });
      return;
    }

    try {
      const result = await ProcessDidarPreInvoiceWebhook(req.body);
      const httpStatus = result.ok || result.skipped ? 200 : 500;
      await RecordWebhookLog({
        source: "didar",
        route: ctx.route,
        method: ctx.method,
        status: result.ok ? "processed" : result.skipped ? "received" : "failed",
        httpStatus,
        authOk: auth.authOk,
        externalId: externalId || result.payload?.quoteId || "",
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        query: ctx.query,
        headers: ctx.headers,
        payload: ctx.payload,
        error: result.error || (!auth.authOk ? auth.reason : ""),
        durationMs: Date.now() - started,
      }).catch(() => undefined);

      if (!result.ok && !result.skipped) {
        res.status(500).json({ ok: false, message: result.error || "پردازش webhook ناموفق بود." });
        return;
      }

      res.status(200).json({
        ok: true,
        smsSent: result.ok && !result.skipped,
        skipped: Boolean(result.skipped),
        message: result.error || (result.ok ? "پیش‌فاکتور دریافت شد." : "رد شد."),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Didar pre-invoice webhook failed";
      await RecordWebhookLog({
        source: "didar",
        route: ctx.route,
        method: ctx.method,
        status: "failed",
        httpStatus: 500,
        authOk: auth.authOk,
        externalId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        query: ctx.query,
        headers: ctx.headers,
        payload: ctx.payload,
        error: message,
        durationMs: Date.now() - started,
      }).catch(() => undefined);
      res.status(500).json({ ok: false, message });
    }
  })
);

router.post(
  "/webhooks/bale/:secret",
  AsyncHandler(async (req, res) => {
    const started = Date.now();
    const ctx = WebhookLogContextFromRequest(req);
    const secret = String(req.params.secret || "").trim();
    const authOk = await VerifyBaleWebhookSecret(secret);
    const externalId = ExtractWebhookExternalId("bale", req.body);

    if (!authOk) {
      await RecordWebhookLog({
        source: "bale",
        route: ctx.route,
        method: ctx.method,
        status: "failed",
        httpStatus: 401,
        authOk: false,
        externalId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        query: ctx.query,
        headers: ctx.headers,
        payload: ctx.payload,
        error: "Invalid Bale webhook secret.",
        durationMs: Date.now() - started,
      }).catch(() => undefined);

      res.status(401).json({ ok: false });
      return;
    }

    try {
      const processed = await ProcessBaleWebhookBody(req.body);
      await RecordWebhookLog({
        source: "bale",
        route: ctx.route,
        method: ctx.method,
        status: processed ? "processed" : "received",
        httpStatus: 200,
        authOk: true,
        externalId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        query: ctx.query,
        headers: ctx.headers,
        payload: ctx.payload,
        error: "",
        durationMs: Date.now() - started,
      }).catch(() => undefined);

      res.status(200).json({ ok: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Bale webhook failed";
      await RecordWebhookLog({
        source: "bale",
        route: ctx.route,
        method: ctx.method,
        status: "failed",
        httpStatus: 500,
        authOk: true,
        externalId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        query: ctx.query,
        headers: ctx.headers,
        payload: ctx.payload,
        error: message,
        durationMs: Date.now() - started,
      }).catch(() => undefined);
      res.status(500).json({ ok: false });
    }
  })
);

export default router;
