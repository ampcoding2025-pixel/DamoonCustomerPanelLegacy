/** Returns true when value is a plain object (not null, not an array). */
export function IsRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Reads a trimmed string field from a record, or empty string when missing. */
export function StringField(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return value == null ? "" : String(value).trim();
}
