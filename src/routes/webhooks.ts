import { Router } from "express";
import AsyncHandler from "../middleware/asyncHandler";
import { ProcessBaleWebhookBody, VerifyBaleWebhookSecret } from "../utils/bale";

const router = Router();

router.post(
  "/webhooks/bale/:secret",
  AsyncHandler(async (req, res) => {
    const secret = String(req.params.secret || "").trim();
    if (!(await VerifyBaleWebhookSecret(secret))) {
      res.sendStatus(404);
      return;
    }

    await ProcessBaleWebhookBody(req.body);
    res.sendStatus(200);
  })
);

export default router;
