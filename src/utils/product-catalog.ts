import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { DidarProduct } from "../models/didar-product";
import { CatalogFromProduct, DIDAR_CATALOG_FILTER, type CatalogPage, type CatalogProduct } from "./purchase-request";
import { PersianLooseSource } from "./didar-grid-query";
import { ToEnglishDigits } from "./password";

export type CatalogCell = string | number;

export type CatalogColumn = {
  field: string;
  headerName: string;
  numeric: boolean;
};

export type CatalogRow = Record<string, CatalogCell>;

/** One worksheet (tab) of a subcategory workbook — the last level that lists products. */
export type CatalogGroup = {
  id: string;
  title: string;
  columns: CatalogColumn[];
  rows: CatalogRow[];
  codeField: string;
  titleField: string;
};

/** One xlsx file inside a category folder. */
export type CatalogSubcategory = {
  id: string;
  title: string;
  groups: CatalogGroup[];
  count: number;
};

/** One folder inside `products/`, described by its `details` file. */
export type CatalogCategory = {
  id: string;
  title: string;
  children: CatalogSubcategory[];
  count: number;
};

export type CatalogSelection = {
  category: CatalogCategory | null;
  subcategory: CatalogSubcategory | null;
  group: CatalogGroup | null;
};

const CATALOG_ROOT = path.resolve(process.cwd(), "products");
const DETAILS_FILE = "details";
const RECHECK_MS = 5000;

type CachedWorkbook = { mtimeMs: number; size: number; groups: CatalogGroup[] };

const workbookCache = new Map<string, CachedWorkbook>();
let cachedCatalog: { at: number; categories: CatalogCategory[] } | null = null;
let pendingCatalog: Promise<CatalogCategory[]> | null = null;

function shortId(value: string): string {
  return createHash("sha1").update(value).digest("hex").slice(0, 10);
}

function parseDetails(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of raw.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const index = line.indexOf(":");
    if (index <= 0) {
      continue;
    }
    const key = line.slice(0, index).trim().toLowerCase();
    const value = line.slice(index + 1).trim();
    if (key && value) {
      result[key] = value;
    }
  }
  return result;
}

/** Excel error values (#REF!, #N/A, …), whether stored as an error, a formula result or pasted as text. */
const EXCEL_ERROR = /^#(REF!|N\/A|VALUE!|DIV\/0!|NAME\?|NULL!|NUM!|SPILL!|CALC!)$/i;

function cellValue(cell: ExcelJS.Cell): CatalogCell {
  const value = cell.value;
  if (typeof value === "number") {
    return value;
  }
  const result = value && typeof value === "object" && "result" in value ? value.result : undefined;
  if (value && typeof value === "object" && ("error" in value || (result && typeof result === "object" && "error" in result))) {
    return "";
  }
  if (value && typeof value === "object" && "result" in value && typeof value.result === "number") {
    return value.result;
  }
  const text = String(cell.text ?? "").replace(/\s+/g, " ").trim();
  return EXCEL_ERROR.test(text) ? "" : text;
}

/** Every product sheet is laid out as: column 1 = code, column 2 = product name. */
const NAME_COLUMN = 1;

function isBlank(value: CatalogCell | undefined): boolean {
  return value === undefined || value === "";
}

function isNumberLike(value: CatalogCell | undefined): boolean {
  return typeof value === "number" || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value));
}

function isCodeHeader(header: string): boolean {
  return /کد|code/i.test(header);
}

export function ParseCatalogSheet(sheet: ExcelJS.Worksheet): CatalogGroup | null {
  const grid: CatalogCell[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values: CatalogCell[] = [];
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      values[colNumber - 1] = cellValue(cell);
    });
    if (values.some((value) => !isBlank(value))) {
      grid.push(values);
    }
  });
  if (!grid.length) {
    return null;
  }

  const [headerRow, ...dataRows] = grid;
  const width = Math.max(...grid.map((row) => row.length));
  const columns: CatalogColumn[] = [];
  for (let index = 0; index < width; index += 1) {
    const hasData = dataRows.some((row) => !isBlank(row[index]));
    // The name column stays even when every name is broken, so blank names can be filled below.
    if (!hasData && index !== NAME_COLUMN) {
      continue;
    }
    const header = String(headerRow[index] ?? "").trim() || `ستون ${(index + 1).toLocaleString("fa-IR")}`;
    const numeric =
      index !== NAME_COLUMN && !isCodeHeader(header) && dataRows.every((row) => isBlank(row[index]) || isNumberLike(row[index]));
    columns.push({ field: `c${index}`, headerName: header, numeric });
  }
  if (!columns.length) {
    return null;
  }

  const rows = dataRows.map((row) => {
    const record: CatalogRow = {};
    for (const column of columns) {
      const value = row[Number(column.field.slice(1))];
      if (!isBlank(value)) {
        record[column.field] = column.numeric ? Number(value) : String(value);
      }
    }
    return record;
  });

  const codeField = columns.find((column) => isCodeHeader(column.headerName))?.field || columns[0].field;
  const titleField =
    columns.find((column) => column.field === `c${NAME_COLUMN}` && column.field !== codeField)?.field ||
    columns.find((column) => /^نام|name/i.test(column.headerName))?.field ||
    columns.find((column) => column.field !== codeField)?.field ||
    codeField;

  // A row whose name is missing or an Excel error (e.g. #REF!) is shown as "<sheet> <code>" instead.
  if (titleField !== codeField) {
    for (const row of rows) {
      const code = String(row[codeField] ?? "").trim();
      if (isBlank(row[titleField]) && code) {
        row[titleField] = `${sheet.name.trim()} ${code}`;
      }
    }
  }

  return {
    id: shortId(sheet.name),
    title: sheet.name.trim(),
    columns,
    rows,
    codeField,
    titleField,
  };
}

async function readWorkbook(file: string): Promise<CatalogGroup[]> {
  const stat = await fs.stat(file);
  const cached = workbookCache.get(file);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.groups;
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(file);
  const groups = workbook.worksheets
    .filter((sheet) => sheet.state !== "hidden" && sheet.state !== "veryHidden")
    .map(ParseCatalogSheet)
    .filter((group): group is CatalogGroup => Boolean(group));
  workbookCache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, groups });
  return groups;
}

async function readCategory(folder: string): Promise<CatalogCategory | null> {
  const dir = path.join(CATALOG_ROOT, folder);
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const details = parseDetails(await fs.readFile(path.join(dir, DETAILS_FILE), "utf8").catch(() => ""));

  const files = entries
    .filter((entry) => entry.isFile() && /\.xlsx$/i.test(entry.name) && !entry.name.startsWith("~$"))
    .map((entry) => ({ name: entry.name, title: entry.name.replace(/\.xlsx$/i, "").trim() }))
    .sort((a, b) => a.title.localeCompare(b.title, "fa"));

  const children: CatalogSubcategory[] = [];
  for (const { name, title } of files) {
    try {
      const groups = await readWorkbook(path.join(dir, name));
      if (!groups.length) {
        continue;
      }
      children.push({
        id: shortId(title),
        title,
        groups,
        count: groups.reduce((sum, group) => sum + group.rows.length, 0),
      });
    } catch (err) {
      console.error(`[catalog] could not read ${folder}/${name}:`, err instanceof Error ? err.message : err);
    }
  }

  return {
    id: folder,
    title: details["name"] || folder,
    children,
    count: children.reduce((sum, child) => sum + child.count, 0),
  };
}

async function buildCatalog(): Promise<CatalogCategory[]> {
  const entries = await fs.readdir(CATALOG_ROOT, { withFileTypes: true }).catch(() => []);
  const categories: CatalogCategory[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) {
      continue;
    }
    const category = await readCategory(entry.name);
    if (category) {
      categories.push(category);
    }
  }
  return categories.sort((a, b) => a.title.localeCompare(b.title, "fa"));
}

/** Reads the `products/` folder tree; workbooks are re-parsed only when their file changes. */
export async function LoadProductCatalog(): Promise<CatalogCategory[]> {
  if (cachedCatalog && Date.now() - cachedCatalog.at < RECHECK_MS) {
    return cachedCatalog.categories;
  }
  if (!pendingCatalog) {
    pendingCatalog = buildCatalog()
      .then((categories) => {
        cachedCatalog = { at: Date.now(), categories };
        return categories;
      })
      .finally(() => {
        pendingCatalog = null;
      });
  }
  return pendingCatalog;
}

/** Resolves `?cat=&sub=&group=`; a subcategory with a single tab jumps straight to its product table. */
export function ResolveCatalogSelection(
  categories: CatalogCategory[],
  query: { cat?: unknown; sub?: unknown; group?: unknown }
): CatalogSelection {
  const category = categories.find((item) => item.id === String(query.cat || "")) || null;
  const subcategory = category?.children.find((item) => item.id === String(query.sub || "")) || null;
  let group = subcategory?.groups.find((item) => item.id === String(query.group || "")) || null;
  if (subcategory && !group && subcategory.groups.length === 1) {
    group = subcategory.groups[0];
  }
  return { category, subcategory: category ? subcategory : null, group: subcategory ? group : null };
}

/** Cart ids for sheet rows are `catalog:<product code>`; Didar products keep their raw Didar Id. */
export const CATALOG_ITEM_PREFIX = "catalog:";
export const FILE_PRODUCT_SOURCE = "file";

export type CatalogOrderItem = {
  code: string;
  title: string;
  unit: string;
};

/** Looks sheet rows up by product code; the first sheet that lists a code wins. */
export async function FindCatalogItems(codes: string[]): Promise<Map<string, CatalogOrderItem>> {
  const wanted = new Set(codes.map((code) => code.trim()).filter(Boolean));
  const found = new Map<string, CatalogOrderItem>();
  if (!wanted.size) {
    return found;
  }
  const categories = await LoadProductCatalog();
  for (const category of categories) {
    for (const subcategory of category.children) {
      for (const group of subcategory.groups) {
        const unitField = group.columns.find((column) => /واحد|unit/i.test(column.headerName))?.field;
        for (const row of group.rows) {
          const code = String(row[group.codeField] ?? "").trim();
          if (!wanted.has(code) || found.has(code)) {
            continue;
          }
          found.set(code, {
            code,
            title: String(row[group.titleField] ?? "").trim() || code,
            unit: unitField ? String(row[unitField] ?? "").trim() : "",
          });
        }
      }
    }
  }
  return found;
}

export type CatalogPlacement = {
  category: string;
  subcategory: string;
};

/** Maps every sheet product code to the category and subcategory it is listed under; the first sheet wins. */
export async function CatalogPlacementIndex(): Promise<Map<string, CatalogPlacement>> {
  const index = new Map<string, CatalogPlacement>();
  const categories = await LoadProductCatalog();
  for (const category of categories) {
    for (const subcategory of category.children) {
      for (const group of subcategory.groups) {
        for (const row of group.rows) {
          const code = String(row[group.codeField] ?? "").trim();
          if (code && !index.has(code)) {
            index.set(code, { category: category.title, subcategory: subcategory.title });
          }
        }
      }
    }
  }
  return index;
}

export const SEARCH_RESULTS_LIMIT = 500;

export type CatalogSearchResult = {
  columns: CatalogColumn[];
  rows: CatalogRow[];
  codeField: string;
  titleField: string;
  total: number;
};

/** Full-text search over every sheet row (code, name, other cells, category path); one row per product code. */
export function SearchProductCatalog(categories: CatalogCategory[], query: string, limit = SEARCH_RESULTS_LIMIT): CatalogSearchResult {
  const columns: CatalogColumn[] = [
    { field: "code", headerName: "کد کالا", numeric: false },
    { field: "title", headerName: "نام محصول", numeric: false },
    { field: "category", headerName: "دسته", numeric: false },
    { field: "subcategory", headerName: "زیردسته", numeric: false },
    { field: "group", headerName: "گروه", numeric: false },
  ];
  const term = String(query || "").trim();
  if (!term) {
    return { columns, rows: [], codeField: "code", titleField: "title", total: 0 };
  }
  const rx = new RegExp(PersianLooseSource(term), "i");
  const seen = new Set<string>();
  const rows: CatalogRow[] = [];
  let total = 0;
  for (const category of categories) {
    for (const subcategory of category.children) {
      for (const group of subcategory.groups) {
        for (const row of group.rows) {
          const code = String(row[group.codeField] ?? "").trim();
          if (!code || seen.has(code)) {
            continue;
          }
          const haystack = [...Object.values(row), category.title, subcategory.title, group.title].join(" ");
          if (!rx.test(haystack)) {
            continue;
          }
          seen.add(code);
          total += 1;
          if (rows.length < limit) {
            rows.push({
              code,
              title: String(row[group.titleField] ?? "").trim() || code,
              category: category.title,
              subcategory: subcategory.title,
              group: group.title,
            });
          }
        }
      }
    }
  }
  return { columns, rows, codeField: "code", titleField: "title", total };
}

/** Products table rows from both sources: Didar sync and the `products/` Excel files. */
export const PRODUCT_TABLE_FILTER = { source: { $in: ["didar", FILE_PRODUCT_SOURCE] } };

/** Flattens the `products/` tree into product docs keyed `catalog:<code>`; the first sheet that lists a code wins. */
export function CatalogToProductDocs(categories: CatalogCategory[], syncedAt = new Date()): Record<string, unknown>[] {
  const docs = new Map<string, Record<string, unknown>>();
  for (const category of categories) {
    for (const subcategory of category.children) {
      for (const group of subcategory.groups) {
        const unitField = group.columns.find((column) => /واحد|unit/i.test(column.headerName))?.field;
        const descField = group.columns.find((column) => /توضیحات|description/i.test(column.headerName))?.field;
        for (const row of group.rows) {
          const code = String(row[group.codeField] ?? "").trim();
          const Id = CATALOG_ITEM_PREFIX + code;
          if (!code || docs.has(Id)) {
            continue;
          }
          docs.set(Id, {
            Id,
            Code: code,
            Title: String(row[group.titleField] ?? "").trim() || code,
            Unit: unitField ? String(row[unitField] ?? "").trim() : "",
            Description: descField ? String(row[descField] ?? "").trim() : "",
            CategoryTitle: category.title,
            SubcategoryTitle: subcategory.title,
            GroupTitle: group.title,
            IsActive: true,
            source: FILE_PRODUCT_SOURCE,
            syncedAt,
          });
        }
      }
    }
  }
  return [...docs.values()];
}

/** Pages the live `products/` catalog. Same rows as /products, not the synced Mongo copy. */
export function PageCatalogProducts(docs: Record<string, unknown>[], term: string, page: number, limit: number): CatalogPage {
  const q = ToEnglishDigits(term).trim();
  const size = Math.min(80, Math.max(1, Math.floor(limit) || 40));
  const current = Math.max(1, Math.floor(page) || 1);
  const skip = (current - 1) * size;
  const rx = q ? new RegExp(PersianLooseSource(q), "i") : null;
  const matched = docs.filter((doc) => {
    if (!rx) {
      return true;
    }
    // Category and sheet titles are chosen from the sidebar. Matching them here
    // makes a word like «شیر» return every row in «شیرآلات».
    return rx.test([doc.Title, doc.Code, doc.Description, doc.Unit].join(" "));
  });
  const codeOnly = (doc: Record<string, unknown>) => {
    const title = String(doc.Title ?? "").trim();
    const code = String(doc.Code ?? "").trim();
    return !title || title === code;
  };
  matched.sort(
    (a, b) =>
      Number(codeOnly(a)) - Number(codeOnly(b)) ||
      String(a.Title).localeCompare(String(b.Title), "fa") ||
      String(a.Code).localeCompare(String(b.Code), "fa")
  );
  const slice = matched.slice(skip, skip + size);
  const products = slice.map(CatalogFromProduct).filter((item): item is CatalogProduct => Boolean(item));
  return { products, page: current, total: matched.length, done: skip + slice.length >= matched.length };
}

/** Customer picker. Null when `products/` has no rows, so the caller can fall back to Didar. */
export async function ListFileCatalogPage(
  q: string,
  page: number,
  limit: number,
  scope: { cat?: string; sub?: string; group?: string } = {}
): Promise<CatalogPage | null> {
  const categories = await LoadProductCatalog();
  if (!categories.some((category) => category.count > 0)) {
    return null;
  }
  let scoped = categories;
  if (scope.cat) {
    const category = categories.find((item) => item.id === scope.cat);
    if (!category) {
      return { products: [], page: 1, total: 0, done: true };
    }
    let children = scope.sub ? category.children.filter((child) => child.id === scope.sub) : category.children;
    if (scope.group) {
      children = children.map((child) => ({ ...child, groups: child.groups.filter((group) => group.id === scope.group) }));
    }
    scoped = [{ ...category, children, count: children.reduce((sum, child) => sum + child.count, 0) }];
  }
  const groups: { group: CatalogGroup; category: string }[] = [];
  for (const category of scoped) {
    for (const child of category.children) {
      for (const group of child.groups) {
        if (group.rows.length) groups.push({ group, category: category.title });
      }
    }
  }
  return PageSheetRows(groups, q, page, limit);
}

/** Pages sheet rows and keeps every filled column, not only the name and the code. */
function PageSheetRows(
  groups: { group: CatalogGroup; category: string }[],
  term: string,
  page: number,
  limit: number
): CatalogPage {
  const q = ToEnglishDigits(term).trim();
  const size = Math.min(80, Math.max(1, Math.floor(limit) || 40));
  const current = Math.max(1, Math.floor(page) || 1);
  const rx = q ? new RegExp(PersianLooseSource(q), "i") : null;
  const seen = new Set<string>();
  const matched: CatalogProduct[] = [];
  const usedGroups: CatalogGroup[] = [];

  for (const { group, category } of groups) {
    const unitField = group.columns.find((column) => /واحد|unit/i.test(column.headerName))?.field;
    for (const row of group.rows) {
      const code = String(row[group.codeField] ?? "").trim();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      const cells: Record<string, string> = {};
      for (const column of group.columns) {
        const value = String(row[column.field] ?? "").trim();
        if (!value) continue;
        cells[column.headerName] = value;
      }
      const title = String(row[group.titleField] ?? "").trim() || code;
      const haystack = [title, code, ...Object.values(cells)].join(" ");
      if (rx && !rx.test(haystack)) continue;
      if (!usedGroups.includes(group)) usedGroups.push(group);
      matched.push({
        id: CATALOG_ITEM_PREFIX + code,
        title,
        code,
        unit: unitField ? String(row[unitField] ?? "").trim() : "",
        unitPrice: 0,
        stock: "",
        category,
        cells,
      });
    }
  }

  const codeOnly = (product: CatalogProduct) => !product.title || product.title === product.code;
  matched.sort(
    (a, b) =>
      Number(codeOnly(a)) - Number(codeOnly(b)) ||
      a.title.localeCompare(b.title, "fa") ||
      a.code.localeCompare(b.code, "fa")
  );
  const skip = (current - 1) * size;
  const products = matched.slice(skip, skip + size);
  const headers: string[] = [];
  const headerSeen = new Set<string>();
  for (const group of usedGroups) {
    for (const column of group.columns) {
      if (headerSeen.has(column.headerName)) continue;
      if (!matched.some((product) => product.cells?.[column.headerName])) continue;
      headerSeen.add(column.headerName);
      headers.push(column.headerName);
    }
  }
  const columns = headers.map((header) => ({ key: header, label: header }));
  return { products, columns, page: current, total: matched.length, done: skip + products.length >= matched.length };
}

/** Writes every `products/` row into the products table and drops file rows that no longer exist. */
export async function SyncProductsFromFiles(): Promise<{ upserted: number; removed: number }> {
  const syncedAt = new Date();
  const docs = CatalogToProductDocs(await LoadProductCatalog(), syncedAt);
  for (let i = 0; i < docs.length; i += 500) {
    await DidarProduct.bulkWrite(
      docs.slice(i, i + 500).map((doc) => ({
        updateOne: { filter: { Id: doc.Id }, update: { $set: doc }, upsert: true },
      })),
      { ordered: false }
    );
  }
  // Only after a non-empty read, so a missing products/ folder never wipes the table.
  const removed = docs.length
    ? (await DidarProduct.deleteMany({ source: FILE_PRODUCT_SOURCE, syncedAt: { $lt: syncedAt } })).deletedCount
    : 0;
  return { upserted: docs.length, removed };
}

/** Maps sheet product codes to synced Didar products so they can be added to the purchase cart. */
export async function MatchDidarProducts(codes: string[]): Promise<Record<string, CatalogProduct>> {
  const wanted = [...new Set(codes.map((code) => code.trim()).filter(Boolean))];
  if (!wanted.length) {
    return {};
  }
  const variants = wanted.flatMap((code) => [code, ` ${code}`, `${code} `, ` ${code} `]);
  const docs = await DidarProduct.find({ ...DIDAR_CATALOG_FILTER, Code: { $in: variants } }).lean();
  const matches: Record<string, CatalogProduct> = {};
  for (const doc of docs) {
    const product = CatalogFromProduct(doc);
    const code = product?.code.trim();
    if (product && code && !matches[code]) {
      matches[code] = { ...product, code };
    }
  }
  return matches;
}
