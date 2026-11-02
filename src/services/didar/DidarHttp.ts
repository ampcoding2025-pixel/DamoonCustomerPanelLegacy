import { IsRecord } from "@/helpers/record";
import { HttpError } from "../../utils/http-error";

/** Base URL for all Didar REST calls. */
const BASE = "https://app.didar.me/api";

/** Default network timeout for Didar requests (milliseconds). */
const TIMEOUT = 25000;

/** Removes API keys from error text before showing to users. */
function SanitizeText(value: unknown): string {
  return String(value || "").replace(/apikey=[^&\s'"]+/gi, "apikey=***");
}

/** Network-level failure (DNS, TLS, timeout) with the underlying code kept, e.g. SELF_SIGNED_CERT_IN_CHAIN. */
export function DidarNetworkError(err: unknown): HttpError {
  const cause = (err as { cause?: { code?: unknown; message?: unknown } } | null)?.cause;
  const name = (err as { name?: unknown } | null)?.name;
  const code = String(cause?.code || (name === "TimeoutError" ? "TIMEOUT" : "") || cause?.message || "").trim();
  console.error("[didar] network error:", code || err);
  return new HttpError(code ? `اتصال به دیدار برقرار نشد (${SanitizeText(code)}).` : "اتصال به دیدار برقرار نشد.", 502);
}

/** Builds a human-readable error from a Didar JSON payload or HTTP status. */
function ErrorFromPayload(payload: unknown, status: number): string {
  if (IsRecord(payload)) {
    for (const key of ["Message", "message", "Error", "error", "Description"]) {
      const value = payload[key];
      if (typeof value === "string" && value.trim()) {
        return SanitizeText(value.trim());
      }
    }
    const nested = payload.Response;
    if (IsRecord(nested)) {
      for (const key of ["Message", "Error"]) {
        const value = nested[key];
        if (typeof value === "string" && value.trim()) {
          return SanitizeText(value.trim());
        }
      }
    }
  }
  return `پاسخ نامعتبر از دیدار (${status}).`;
}

/** Parses JSON from a fetch Response or throws HttpError. */
async function ParseJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(ErrorFromPayload(null, res.status), 502);
  }
}

/** Throws when HTTP status or Didar Success flag indicates failure. */
function AssertOk(res: Response, payload: unknown): void {
  if (!res.ok || (IsRecord(payload) && payload.Success === false)) {
    throw new HttpError(ErrorFromPayload(payload, res.status), 502);
  }
}

/** POST JSON to a Didar API path with apikey query authentication. */
export async function PostDidarJson(
  key: string,
  path: string,
  body: unknown,
  timeout = TIMEOUT
): Promise<unknown> {
  const url = new URL(`${BASE}/${String(path).replace(/^\//, "")}`);
  url.searchParams.set("apikey", key);

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (err) {
    throw DidarNetworkError(err);
  }

  const payload = await ParseJson(res);
  AssertOk(res, payload);
  return payload;
}

/** POST multipart form data to a Didar API path. */
export async function PostDidarMultipart(
  key: string,
  path: string,
  form: FormData,
  timeout = TIMEOUT
): Promise<unknown> {
  const url = new URL(`${BASE}/${String(path).replace(/^\//, "")}`);
  url.searchParams.set("apikey", key);

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: form,
      signal: AbortSignal.timeout(timeout),
    });
  } catch (err) {
    throw DidarNetworkError(err);
  }

  const payload = await ParseJson(res);
  AssertOk(res, payload);
  return payload;
}

/** Tries multiple API path spellings until one succeeds. */
export async function PostDidarJsonWithFallback(
  key: string,
  paths: string[],
  body: unknown
): Promise<unknown> {
  let last: unknown;
  for (const path of paths) {
    try {
      return await PostDidarJson(key, path, body);
    } catch (err) {
      last = err;
    }
  }
  throw last instanceof Error ? last : new HttpError("درخواست به دیدار ناموفق بود.", 502);
}

/** Tries multiple multipart path spellings until one succeeds. */
export async function PostDidarMultipartWithFallback(
  key: string,
  paths: string[],
  form: FormData
): Promise<unknown> {
  let last: unknown;
  for (const path of paths) {
    try {
      return await PostDidarMultipart(key, path, form);
    } catch (err) {
      last = err;
    }
  }
  throw last instanceof Error ? last : new HttpError("درخواست به دیدار ناموفق بود.", 502);
}

/** Extracts an activity id from varied Didar save responses. */
export function UnpackActivityId(payload: unknown, isId: (value: unknown) => string): string {
  if (typeof payload === "string" && payload.trim()) {
    return payload.trim();
  }
  if (!IsRecord(payload)) {
    return "";
  }

  if (typeof payload.Response === "string" && payload.Response.trim()) {
    return payload.Response.trim();
  }

  const nested = payload.Response;
  if (IsRecord(nested)) {
    const activity = IsRecord(nested.Activity) ? nested.Activity : nested;
    const id = isId(activity.Id ?? activity.id ?? nested.Id ?? nested.id);
    if (id) {
      return id;
    }
  }

  const root = IsRecord(payload.Activity) ? payload.Activity : payload;
  return isId(root.Id ?? root.id);
}
