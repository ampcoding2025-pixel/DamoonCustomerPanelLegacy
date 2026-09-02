import type { NextFunction, Request, Response } from "express";
import { WantsJson } from "@/helpers/http";
import { GetErrorMessage } from "../../helpers/error";
import {
  PURCHASE_FILE_LIMIT,
  PurchaseFileUpload,
} from "../../utils/purchase-files";

/** Multer middleware that handles purchase file uploads with JSON or redirect error responses. */
export function AcceptPurchaseFiles(req: Request, res: Response, next: NextFunction): void {
  PurchaseFileUpload.array("files", PURCHASE_FILE_LIMIT)(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    const code = err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : "";
    const message =
      code === "LIMIT_FILE_SIZE"
        ? "حجم هر فایل حداکثر ۵ مگابایت است."
        : code === "LIMIT_FILE_COUNT" || code === "LIMIT_UNEXPECTED_FILE"
          ? "فقط یک فایل می‌توانید پیوست کنید."
          : GetErrorMessage(err, "آپلود فایل انجام نشد.");

    if (WantsJson(req)) {
      res.status(400).json({ ok: false, message });
      return;
    }

    req.session.flash = { type: "error", message };
    res.redirect("/purchase-requests");
  });
}

/** Finishes a purchase request action with JSON or redirect + flash. */
export function FinishPurchase(
  req: Request,
  res: Response,
  ok: boolean,
  message: string,
  extra: Record<string, unknown> = {}
): void {
  if (WantsJson(req)) {
    if (ok) {
      req.session.flash = { type: "ok", message };
    }
    req.session.save(() => {
      res.status(ok ? 200 : 400).json({ ok, message, redirect: ok ? "/purchase-requests" : "", ...extra });
    });
    return;
  }

  req.session.flash = { type: ok ? "ok" : "error", message };
  res.redirect("/purchase-requests");
}

/** Finishes a deal workspace action with JSON or redirect + flash. */
export function FinishDealAction(req: Request, res: Response, ok: boolean, message: string, redirectTo: string): void {
  if (WantsJson(req)) {
    if (ok) {
      req.session.flash = { type: "ok", message };
    }
    req.session.save(() => {
      res.status(ok ? 200 : 400).json({ ok, message, redirect: ok ? redirectTo : "" });
    });
    return;
  }

  req.session.flash = { type: ok ? "ok" : "error", message };
  res.redirect(redirectTo);
}
