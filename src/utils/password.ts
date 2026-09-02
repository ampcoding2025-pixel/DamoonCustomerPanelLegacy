import bcrypt from "bcryptjs";

const SALT_ROUNDS = 12;

/** Hashes a plaintext password with bcrypt. */
export function HashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

/** Compares a plaintext password against a stored bcrypt hash. */
export function ComparePassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Converts Persian/Arabic numerals to ASCII digits. */
export function ToEnglishDigits(value: unknown): string {
  return String(value || "")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

/** Normalizes a mobile input by digit conversion and whitespace removal. */
export function NormalizeMobile(value: unknown): string {
  return ToEnglishDigits(value).replace(/\s+/g, "").trim();
}
