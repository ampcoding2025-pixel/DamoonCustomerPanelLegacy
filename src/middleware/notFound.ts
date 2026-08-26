import type { NextFunction, Request, Response } from "express";
import config from "../config";

export default function notFound(req: Request, res: Response, _next: NextFunction): void {
  if (req.path.startsWith("/api")) {
    res.status(404).json({
      ok: false,
      message: "مسیر یافت نشد | Route not found",
    });
    return;
  }

  res.status(404).render("404", {
    title: "صفحه پیدا نشد",
    appName: config.appName,
    page: "404",
  });
}
