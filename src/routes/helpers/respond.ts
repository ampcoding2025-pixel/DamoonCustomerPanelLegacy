import type { NextFunction, Request, Response } from "express";
import { WantsJson } from "@/helpers/http";
import { GetErrorMessage } from "../../helpers/error";
import {
  PURCHASE_FILE_LIMIT,
  PurchaseFileUpload,
} from "../../utils/purchase-files";

/** Multer middleware that handles purchase file uploads with JSON or redirect error responses. */
// Customers can no longer attach files: parse the multipart text fields and reject any file part.
export function AcceptPurchaseFiles(req: Request, res: Response, next: NextFunction): void {
  PurchaseFileUpload.none()(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    const code = err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : "";
    const message =
      code === "LIMIT_FILE_SIZE"
        ? "حجم هر فایل حداکثر ۵ مگابایت است."
        : code === "LIMIT_FILE_COUNT" || code === "LIMIT_UNEXPECTED_FILE"
          ? "ارسال فایل در ثبت سفارش امکان‌پذیر نیست."
          : GetErrorMessage(err, "بارگذاری فایل انجام نشد. لطفاً دوباره تلاش کنید.");

    if (WantsJson(req)) {
      res.status(400).json({ ok: false, message });
      return;
    }

    req.session.flash = { type: "error", message };
    res.redirect("/checkout");
  });
}

/** Multer middleware for the customer "submit a request" form: up to PURCHASE_FILE_LIMIT JPG/PNG/PDF files. */
export function AcceptRequestFiles(req: Request, res: Response, next: NextFunction): void {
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
          ? `حداکثر ${PURCHASE_FILE_LIMIT.toLocaleString("fa-IR")} فایل می‌توانید پیوست کنید.`
          : GetErrorMessage(err, "بارگذاری فایل انجام نشد. لطفاً دوباره تلاش کنید.");
    req.session.flash = { type: "error", message };
    res.redirect("/requests/new");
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
    req.session.save(() => {
      res.status(ok ? 200 : 400).json({ ok, message, ...extra });
    });
    return;
  }

  req.session.flash = { type: ok ? "ok" : "error", message };
  res.redirect(ok ? "/requests" : "/checkout");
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
