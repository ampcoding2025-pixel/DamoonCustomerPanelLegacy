import type { Request, Response } from "express";
import AsyncHandler from "../../middleware/asyncHandler";
import { WantsJson, BodyValue } from "@/helpers/http";
import { StartDidarSync, GetDidarSyncProgress, RunDidarSyncPage, type DidarSyncKind } from "../../utils/didar";
import { GetErrorMessage, GetErrorStatus } from "../../helpers/error";
import { SleepMs } from "./request";

/** Factory for Didar sync POST handlers (JSON pages of 100 rows; HTML waits for completion). */
export function DidarSyncPost(kind: DidarSyncKind, redirectTo: string, failMessage: string) {
  return AsyncHandler(async (req: Request, res: Response) => {
    if (WantsJson(req)) {
      const from = Math.max(0, Math.floor(Number(BodyValue(req, "from")) || 0));
      try {
        res.json({ ok: true, ...await RunDidarSyncPage(kind, from) });
      } catch (err) {
        const progress = GetDidarSyncProgress(kind);
        res.status(GetErrorStatus(err)).json({
          ok: false,
          ...progress,
          error: GetErrorMessage(err, failMessage),
          message: GetErrorMessage(err, failMessage),
        });
      }
      return;
    }

    req.setTimeout(30 * 60 * 1000);
    res.setTimeout(30 * 60 * 1000);

    try {
      const result = StartDidarSync(kind);
      if (result.running) {
        while (GetDidarSyncProgress(kind).running) {
          await SleepMs(400);
        }
      }
      const done = GetDidarSyncProgress(kind);
      if (done.error) {
        throw new Error(done.error);
      }
      req.session.flash = {
        type: "ok",
        message: done.message || `${Number(done.upserted).toLocaleString("fa-IR")} مورد از دیدار همگام‌سازی شد.`,
      };
    } catch (err) {
      req.session.flash = {
        type: "error",
        message: GetErrorMessage(err, failMessage),
      };
    }

    res.redirect(redirectTo);
  });
}
