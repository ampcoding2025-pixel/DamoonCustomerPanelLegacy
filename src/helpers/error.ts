/** HTTP-aware error with an explicit status code for Express handlers. */
export class HttpError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

/** Resolves an HTTP status from HttpError or any object carrying a status field. */
export function GetErrorStatus(error: unknown, fallback = 500): number {
  if (error instanceof HttpError) {
    return error.status;
  }

  if (error && typeof error === "object" && "status" in error) {
    const status = Number((error as { status?: unknown }).status);
    if (Number.isFinite(status) && status >= 400) {
      return status;
    }
  }

  return fallback;
}

/** Returns a user-facing message from Error instances or a bilingual fallback. */
export function GetErrorMessage(error: unknown, fallback = "خطای داخلی سرور | Internal server error"): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

const BACKEND_NAME = /دیدار|سپیدار|didar|sepidar/i;

/** Customer-portal copy must not name the systems behind the account. */
export function CustomerMessage(error: unknown, fallback: string): string {
  const message = GetErrorMessage(error, fallback);
  return BACKEND_NAME.test(message) ? fallback : message;
}
