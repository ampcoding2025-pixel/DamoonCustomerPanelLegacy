import type { Request } from "express";

/** True when the client expects a JSON body (Accept: application/json). */
export function WantsJson(req: Request): boolean {
  return String(req.headers.accept || "").includes("application/json");
}

/** Reads a single field from the parsed request body. */
export function BodyValue(req: Request, key: string): unknown {
  const body = req.body;
  if (!body || typeof body !== "object") {
    return undefined;
  }
  return (body as Record<string, unknown>)[key];
}

/** Reads a form/body field as string (empty string when absent). */
export function BodyString(req: Request, key: string): string {
  const value = BodyValue(req, key);
  return value == null ? "" : String(value);
}
