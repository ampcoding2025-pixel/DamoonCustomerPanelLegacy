/** Standard paginated list shape used across API responses. */
export interface Paged<T> {
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  items: T[];
}

/** Minimal JSON API envelope. */
export interface ApiEnvelope {
  ok: boolean;
  message?: string;
}
