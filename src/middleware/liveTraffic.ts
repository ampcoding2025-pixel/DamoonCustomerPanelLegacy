import type { NextFunction, Request, Response } from "express";
import { RecordLiveError, RecordLiveRequest } from "../utils/live-metrics";

/** Increments live traffic counters for each request and failed response. */
export default function LiveTraffic(_req: Request, res: Response, next: NextFunction): void {
  RecordLiveRequest();
  res.on("finish", () => {
    if (res.statusCode >= 400) {
      RecordLiveError();
    }
  });
  next();
}
