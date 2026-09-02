import type { NextFunction, Request, Response } from "express";
import config from "../config";
import { GetErrorMessage, GetErrorStatus } from "../helpers/error";

/** Global error handler: JSON for /api routes, rendered page elsewhere. */
export default function ErrorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const status = GetErrorStatus(err);
  const message = GetErrorMessage(err);

  if (config.nodeEnv !== "production") {
    console.error(err);
  }

  if (req.path.startsWith("/api")) {
    res.status(status).json({ ok: false, message });
    return;
  }

  res.status(status).render("error", {
    title: "خطا",
    message,
    appName: config.appName,
    currentUser: res.locals.currentUser || null,
    isDeveloper: Boolean(res.locals.isDeveloper),
  });
}
