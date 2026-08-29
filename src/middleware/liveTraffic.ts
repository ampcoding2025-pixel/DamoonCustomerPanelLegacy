import type { NextFunction, Request, Response } from "express";
import { recordLiveError, recordLiveRequest } from "../utils/live-metrics";

export default function liveTraffic(_req: Request, res: Response, next: NextFunction): void {
  recordLiveRequest();
  res.on("finish", () => {
    if (res.statusCode >= 400) {
      recordLiveError();
    }
  });
  next();
}
