import { Router } from "express";
import asyncHandler from "../middleware/asyncHandler";
import { processBaleWebhookBody, verifyBaleWebhookSecret } from "../utils/bale";

const router = Router();

router.post(
  "/webhooks/bale/:secret",
  asyncHandler(async (req, res) => {
    const secret = String(req.params.secret || "").trim();
    if (!(await verifyBaleWebhookSecret(secret))) {
      res.sendStatus(404);
      return;
    }

    await processBaleWebhookBody(req.body);
    res.sendStatus(200);
  })
);

export default router;
