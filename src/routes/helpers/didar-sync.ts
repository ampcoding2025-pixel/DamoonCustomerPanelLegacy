import type { Request, Response } from "express";
import AsyncHandler from "../../middleware/asyncHandler";
import { WantsJson } from "@/helpers/http";
import { StartDidarSync, GetDidarSyncProgress, type DidarSyncKind } from "../../utils/didar";
import { GetErrorMessage } from "../../helpers/error";
import { SleepMs } from "./request";

/** Factory for Didar sync POST handlers (JSON starts sync; HTML waits for completion). */
export function DidarSyncPost(kind: DidarSyncKind, redirectTo: string, failMessage: string) {
  return AsyncHandler(async (req: Request, res: Response) => {
    if (WantsJson(req)) {
      res.json({ ok: true, ...StartDidarSync(kind) });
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
        message: done.message || `${Number(done.upserted).toLocaleString("fa-IR")} مورد از دیدار سینک شد.`,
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
