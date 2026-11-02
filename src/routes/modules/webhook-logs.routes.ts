import { Router } from "express";
import AsyncHandler from "../../middleware/asyncHandler";
import { RequireDeveloper } from "../../middleware/auth";
import { WantsJson } from "@/helpers/http";
import {
  FormatWebhookLogForCopy,
  GetWebhookLogById,
  ListWebhookLogsPaged,
  ParseWebhookLogQuery,
} from "../../utils/webhook-log";

/** Developer routes for inspecting inbound webhook delivery logs. */
export function CreateWebhookLogRoutes(): Router {
  const router = Router();

  router.get(
    "/developer/webhook-logs/data",
    RequireDeveloper,
    AsyncHandler(async (req, res) => {
      const query = ParseWebhookLogQuery(req.query as Record<string, unknown>);
      res.json({ ok: true, ...(await ListWebhookLogsPaged(query)) });
    })
  );

  router.get(
    "/developer/webhook-logs/:id",
    RequireDeveloper,
    AsyncHandler(async (req, res) => {
      const item = await GetWebhookLogById(String(req.params.id || ""));
      if (!item) {
        res.status(404).json({ ok: false, message: "لاگ یافت نشد." });
        return;
      }
      res.json({ ok: true, item, copyText: FormatWebhookLogForCopy(item) });
    })
  );

  router.get(
    "/developer/webhook-logs",
    RequireDeveloper,
    AsyncHandler(async (req, res) => {
      const filters = ParseWebhookLogQuery(req.query as Record<string, unknown>);
      const history = await ListWebhookLogsPaged(filters);

      if (WantsJson(req)) {
        res.json({ ok: true, filters, ...history });
        return;
      }

      res.render("webhook-logs", {
        title: "وب‌هوک‌ها",
        page: "webhook-logs",
        filters,
        history,
      });
    })
  );

  return router;
}
