import type { NextFunction, Request, Response } from "express";
import config from "../config";
import { getErrorMessage, getErrorStatus } from "../utils/http-error";

export default function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const status = getErrorStatus(err);
  const message = getErrorMessage(err);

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
