import type { GridPageQuery } from "@/types/didar";
import type { Model, SortOrder } from "mongoose";
import type { Request } from "express";
import type { DidarRecord } from "../models/didar-user";
import { ToEnglishDigits } from "./password";

export type { GridPageQuery } from "@/types/didar";

export const GridPageSizes = [20, 50, 100, 200] as const;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Regex source that matches Persian text however it was typed: Arabic/Persian ی, ک and ه, ZWNJ or space between words. */
export function PersianLooseSource(term: string): string {
  return term
    .trim()
    .split(/[\s‌]+/)
    .filter(Boolean)
    .map((word) =>
      Array.from(word)
        .map((ch) => (/[یيى]/.test(ch) ? "[یيى]" : /[کك]/.test(ch) ? "[کك]" : /[هة]/.test(ch) ? "[هة]" : escapeRegex(ch)))
        .join("")
    )
    // Literal ZWNJ, not "\\u200c": the pattern runs in MongoDB (PCRE), which rejects \u escapes.
    .join("[\\s‌]*");
}

export function ParseGridPage(req: Request): GridPageQuery {
  const requestedPage = Math.floor(Number(req.query.page) || 1);
  const requestedLimit = Math.floor(Number(req.query.limit) || 50);
  const limit = (GridPageSizes as readonly number[]).includes(requestedLimit) ? requestedLimit : 50;
  const page = Math.max(1, requestedPage);
  const raw = req.query.q;
  const q = ToEnglishDigits(Array.isArray(raw) ? raw[0] : raw).trim();

  return {
    page,
    limit,
    q,
    skip: (page - 1) * limit,
  };
}

export function DidarSearchFilter(q: string, fields: readonly string[]): Record<string, unknown> {
  const term = q.trim();
  if (!term) {
    return {};
  }

  const rx = new RegExp(PersianLooseSource(term), "i");
  const clauses: Record<string, unknown>[] = fields.map((field) => ({ [field]: rx }));
  const digits = term.replace(/\D/g, "");

  if (digits.length >= 3) {
    const digitRx = new RegExp(escapeRegex(digits), "i");
    clauses.push({ MobilePhone: digitRx });
    clauses.push({ WorkPhone: digitRx });
    clauses.push({ username: digitRx });
    clauses.push({ Id: new RegExp(`^${escapeRegex(digits)}`, "i") });
    clauses.push({ Code: digitRx });
    clauses.push({ CustomerCode: digitRx });
  }

  if (/^[0-9a-f-]{4,}$/i.test(term)) {
    clauses.push({ Id: new RegExp(`^${escapeRegex(term.replace(/-/g, "").slice(0, 8))}`, "i") });
  }

  return { $or: clauses };
}

export async function PagedDidarFind(
  model: Model<DidarRecord>,
  filter: Record<string, unknown>,
  projection: Record<string, 0 | 1>,
  sort: Record<string, SortOrder>,
  pageQuery: GridPageQuery
): Promise<{ rows: DidarRecord[]; total: number; page: number; limit: number }> {
  const total = await model.countDocuments(filter);
  const pageCount = Math.max(1, Math.ceil(total / pageQuery.limit) || 1);
  const page = Math.min(pageQuery.page, pageCount);
  const skip = (page - 1) * pageQuery.limit;
  const rows = (await model.find(filter, projection).sort(sort).skip(skip).limit(pageQuery.limit).lean()) as DidarRecord[];

  return { rows, total, page, limit: pageQuery.limit };
}
