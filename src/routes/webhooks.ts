import { Router } from "express";
import AsyncHandler from "../middleware/asyncHandler";
import { ProcessDidarPreInvoiceWebhook } from "../utils/didar-pre-invoice-webhook";
import {
  ExtractWebhookExternalId,
  RecordWebhookLog,
  WebhookLogContextFromRequest,
} from "../utils/webhook-log";

const router = Router();

router.post(
  "/webhooks/didar/pre-invoice",
  AsyncHandler(async (req, res) => {
    const started = Date.now();
    const ctx = WebhookLogContextFromRequest(req);
    const externalId = ExtractWebhookExternalId("didar", req.body);

    try {
      const result = await ProcessDidarPreInvoiceWebhook(req.body);
      const httpStatus = result.ok || result.skipped ? 200 : 500;
      await RecordWebhookLog({
        source: "didar",
        route: ctx.route,
        method: ctx.method,
        status: result.ok ? "processed" : result.skipped ? "received" : "failed",
        httpStatus,
        authOk: true,
        externalId: externalId || result.payload?.quoteId || "",
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        query: ctx.query,
        headers: ctx.headers,
        payload: ctx.payload,
        error: result.error || "",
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
      res.status(500).json({ ok: false, message });
    }
  })
);

export default router;
