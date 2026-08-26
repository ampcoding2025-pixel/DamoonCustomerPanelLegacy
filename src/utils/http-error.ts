export class HttpError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export function getErrorStatus(error: unknown, fallback = 500): number {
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

export function getErrorMessage(error: unknown, fallback = "خطای داخلی سرور | Internal server error"): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
