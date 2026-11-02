import type { ColDef, GridApi, GridReadyEvent, ICellRendererParams, IRowNode, ValueFormatterParams } from "ag-grid-community";
import { AllCommunityModule } from "ag-grid-community";
import { AgGridProvider, AgGridReact } from "ag-grid-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { CART_CHANGED, CATALOG_ITEM_PREFIX, FaNumber, ReadCart, SetCartQty, type CartItem } from "./cart";
import { gridLocaleText, gridTheme } from "./grid-theme";

type CatalogCell = string | number;
type CatalogRow = Record<string, CatalogCell>;

interface CatalogColumn {
  field: string;
  headerName: string;
  numeric: boolean;
}

interface MatchedProduct {
  id: string;
  title: string;
  code: string;
  unit: string;
  unitPrice: number;
}

interface CatalogTableConfig {
  columns: CatalogColumn[];
  rows: CatalogRow[];
  codeField: string;
  titleField: string;
  matches: Record<string, MatchedProduct>;
}

interface GridContext {
  customerId: string;
  codeField: string;
  titleField: string;
  unitField: string;
  matches: Record<string, MatchedProduct>;
}

const CART_FIELD = "_cart";
const WIDE_SCREEN = "(min-width: 1280px)";
const MIN_COLUMN_WIDTH = 110;
const HEADER_ICONS_WIDTH = 44;

interface TextMetrics {
  cellFont: string;
  headerFont: string;
  cellPadding: number;
  headerPadding: number;
}

const DEFAULT_METRICS: TextMetrics = {
  cellFont: "400 13px IRANSans, Tahoma, sans-serif",
  headerFont: "700 13px IRANSans, Tahoma, sans-serif",
  cellPadding: 34,
  headerPadding: 34,
};
const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Folds Arabic/Persian letter and digit variants so «كمپرسور» matches «کمپرسور» and «۱۲» matches «12». */
function normalizeText(value: string): string {
  let out = "";
  for (const char of value) {
    const fa = FA_DIGITS.indexOf(char);
    const ar = AR_DIGITS.indexOf(char);
    out += fa >= 0 ? String(fa) : ar >= 0 ? String(ar) : char;
  }
  return out
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .replace(/[أإ]/g, "ا")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[\u200c\u200f\u200e]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

function formatNumber(value: unknown): string {
  if (value == null || value === "") {
    return "";
  }
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString("fa-IR", { maximumFractionDigits: 4 }) : String(value);
}

function fontOf(style: CSSStyleDeclaration): string {
  return `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
}

function horizontalPadding(style: CSSStyleDeclaration): number {
  return (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
}

/** Reads the real cell/header typography from the rendered grid so canvas measurements match what is painted. */
function readTextMetrics(root: HTMLElement): TextMetrics | null {
  const cell = root.querySelector<HTMLElement>(".ag-cell.catalog-grid-cell");
  const headerCell = root.querySelector<HTMLElement>(".ag-header-cell");
  const headerText = root.querySelector<HTMLElement>(".ag-header-cell-text");
  if (!cell || !headerCell || !headerText) {
    return null;
  }
  const cellStyle = getComputedStyle(cell);
  return {
    cellFont: fontOf(cellStyle),
    headerFont: fontOf(getComputedStyle(headerText)),
    cellPadding: horizontalPadding(cellStyle) + 4,
    headerPadding: horizontalPadding(getComputedStyle(headerCell)) + 4,
  };
}

/** Widest header or cell text per column across every row, not just the rendered page. */
function measureColumnWidths(columns: CatalogColumn[], rows: CatalogRow[], metrics: TextMetrics): Record<string, number> {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) {
    return {};
  }
  const widths: Record<string, number> = {};
  for (const column of columns) {
    context.font = metrics.headerFont;
    let width = context.measureText(column.headerName).width + metrics.headerPadding + HEADER_ICONS_WIDTH;
    context.font = metrics.cellFont;
    for (const row of rows) {
      const value = row[column.field];
      if (value === undefined || value === "") {
        continue;
      }
      const text = column.numeric ? formatNumber(value) : String(value);
      width = Math.max(width, context.measureText(text).width + metrics.cellPadding);
    }
    widths[column.field] = Math.ceil(Math.max(MIN_COLUMN_WIDTH, width));
  }
  return widths;
}

function CartCell(params: ICellRendererParams<CatalogRow, unknown, GridContext>) {
  const { customerId, codeField, titleField, unitField, matches } = params.context;
  const code = String(params.data?.[codeField] ?? "").trim();
  if (!code) {
    return <span className="flex h-full items-center text-xs text-muted">—</span>;
  }

  const didar = matches[code];
  const item: Omit<CartItem, "quantity"> = {
    id: `${CATALOG_ITEM_PREFIX}${code}`,
    title: String(params.data?.[titleField] ?? "").trim() || code,
    code,
    unit: (unitField ? String(params.data?.[unitField] ?? "").trim() : "") || didar?.unit || "",
    unitPrice: didar?.unitPrice || 0,
  };
  const quantity = ReadCart(customerId).find((line) => line.id === item.id)?.quantity || 0;

  if (!quantity) {
    return (
      <span className="flex h-full items-center">
        <button
          className="inline-flex h-8 items-center rounded-full bg-brand px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-dark"
          type="button"
          onClick={() => SetCartQty(customerId, item, 1)}
        >
          افزودن به سبد
        </button>
      </span>
    );
  }

  return (
    <span className="flex h-full items-center gap-1">
      <button
        className="grid size-8 place-items-center rounded-full bg-brand-soft text-base font-bold text-brand hover:bg-line"
        type="button"
        aria-label="کاهش تعداد"
        onClick={() => SetCartQty(customerId, item, quantity - 1)}
      >
        −
      </button>
      <span className="min-w-7 text-center text-sm font-bold text-brand">{FaNumber(quantity)}</span>
      <button
        className="grid size-8 place-items-center rounded-full bg-brand text-base font-bold text-white hover:bg-brand-dark"
        type="button"
        aria-label="افزودن"
        onClick={() => SetCartQty(customerId, item, quantity + 1)}
      >
        +
      </button>
    </span>
  );
}

function CatalogGridApp({ config, customerId }: { config: CatalogTableConfig; customerId: string }) {
  const { columns, rows, codeField, titleField, matches } = config;
  const [api, setApi] = useState<GridApi<CatalogRow> | null>(null);
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(rows.length);
  const [filtered, setFiltered] = useState(false);
  const searchRef = useRef("");

  const searchIndex = useMemo(() => {
    const index = new WeakMap<CatalogRow, string>();
    for (const row of rows) {
      index.set(row, normalizeText(columns.map((column) => String(row[column.field] ?? "")).join(" ")));
    }
    return index;
  }, [rows, columns]);

  const wide = useMediaQuery(WIDE_SCREEN);
  const showCart = Boolean(customerId && codeField);
  const unitField = useMemo(() => columns.find((column) => /واحد|unit/i.test(column.headerName))?.field || "", [columns]);
  const pinKeyColumns = wide && columns.length > 5;
  const gridRootRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState<TextMetrics>(DEFAULT_METRICS);
  const widths = useMemo(() => measureColumnWidths(columns, rows, metrics), [columns, rows, metrics]);

  const columnDefs = useMemo<ColDef<CatalogRow>[]>(() => {
    const defs: ColDef<CatalogRow>[] = columns.map((column) => {
      const pinned = pinKeyColumns && (column.field === codeField || column.field === titleField);
      const width = widths[column.field] || MIN_COLUMN_WIDTH;
      return {
        field: column.field,
        headerName: column.headerName,
        ...(pinned ? { width, minWidth: width } : { minWidth: width, flex: width }),
        pinned: pinned ? ("right" as const) : undefined,
        cellClass: "catalog-grid-cell",
        filter: column.numeric ? "agNumberColumnFilter" : "agTextColumnFilter",
        filterParams: column.numeric
          ? { maxNumConditions: 1, buttons: ["reset"] }
          : {
              maxNumConditions: 1,
              buttons: ["reset"],
              defaultOption: "contains",
              filterOptions: ["contains", "notContains", "equals", "startsWith", "endsWith", "blank", "notBlank"],
              textFormatter: (value: string) => normalizeText(String(value ?? "")),
            },
        valueFormatter: column.numeric ? (params: ValueFormatterParams<CatalogRow>) => formatNumber(params.value) : undefined,
      };
    });

    if (showCart) {
      defs[wide ? "push" : "unshift"]({
        field: CART_FIELD,
        headerName: "سفارش",
        width: 150,
        minWidth: 150,
        maxWidth: 170,
        sortable: false,
        filter: false,
        floatingFilter: false,
        resizable: false,
        pinned: wide ? "left" : undefined,
        cellRenderer: CartCell,
      });
    }
    return defs;
  }, [columns, codeField, titleField, showCart, pinKeyColumns, wide, widths]);

  const captureMetrics = useCallback(() => {
    void document.fonts.ready.then(() => {
      const next = gridRootRef.current ? readTextMetrics(gridRootRef.current) : null;
      if (next) {
        setMetrics((current) =>
          current.cellFont === next.cellFont &&
          current.headerFont === next.headerFont &&
          current.cellPadding === next.cellPadding &&
          current.headerPadding === next.headerPadding
            ? current
            : next
        );
      }
    });
  }, []);

  const defaultColDef = useMemo<ColDef<CatalogRow>>(
    () => ({
      sortable: true,
      resizable: true,
      floatingFilter: true,
    }),
    []
  );

  const context = useMemo<GridContext>(
    () => ({ customerId, codeField, titleField, unitField, matches }),
    [customerId, codeField, titleField, unitField, matches]
  );

  const syncCounts = useCallback((grid: GridApi<CatalogRow>) => {
    setShown(grid.getDisplayedRowCount());
    setFiltered(grid.isAnyFilterPresent());
  }, []);

  const isExternalFilterPresent = useCallback(() => searchRef.current !== "", []);
  const doesExternalFilterPass = useCallback(
    (node: IRowNode<CatalogRow>) => {
      const terms = searchRef.current.split(" ").filter(Boolean);
      const text = node.data ? searchIndex.get(node.data) || "" : "";
      return terms.every((term) => text.includes(term));
    },
    [searchIndex]
  );

  useEffect(() => {
    searchRef.current = normalizeText(search);
    api?.onFilterChanged();
  }, [search, api]);

  useEffect(() => {
    if (!api || !showCart) {
      return;
    }
    const refresh = () => api.refreshCells({ columns: [CART_FIELD], force: true });
    window.addEventListener(CART_CHANGED, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CART_CHANGED, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [api, showCart]);

  function clearFilters() {
    setSearch("");
    searchRef.current = "";
    api?.setFilterModel(null);
    api?.onFilterChanged();
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3.5 text-sm outline-none focus:border-brand"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="جستجو در همه ستون‌ها (نام، کد، مدل، توان…)"
          aria-label="جستجو در محصولات"
        />
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-muted">
            {shown === rows.length ? `${FaNumber(rows.length)} محصول` : `${FaNumber(shown)} از ${FaNumber(rows.length)} محصول`}
          </span>
          {filtered ? (
            <button
              className="inline-flex h-9 items-center rounded-full bg-brand-soft px-3.5 text-xs font-bold text-brand hover:bg-brand hover:text-white"
              type="button"
              onClick={clearFilters}
            >
              پاک کردن فیلترها
            </button>
          ) : null}
        </div>
      </div>
      <div className="overflow-hidden rounded-[20px] border border-line" ref={gridRootRef}>
        <AgGridProvider modules={[AllCommunityModule]}>
          <AgGridReact<CatalogRow>
            theme={gridTheme}
            rowData={rows}
            columnDefs={columnDefs}
            defaultColDef={defaultColDef}
            context={context}
            enableRtl
            localeText={{ ...gridLocaleText, noRowsToShow: "محصولی با این جستجو و فیلترها یافت نشد" }}
            domLayout="autoHeight"
            pagination
            paginationPageSize={25}
            paginationPageSizeSelector={[25, 50, 100]}
            popupParent={document.body}
            isExternalFilterPresent={isExternalFilterPresent}
            doesExternalFilterPass={doesExternalFilterPass}
            onGridReady={(event: GridReadyEvent<CatalogRow>) => {
              setApi(event.api);
              syncCounts(event.api);
            }}
            onFirstDataRendered={captureMetrics}
            onFilterChanged={(event) => syncCounts(event.api)}
            suppressCellFocus
            enableCellTextSelection
            animateRows
          />
        </AgGridProvider>
      </div>
    </div>
  );
}

function autoMount(): void {
  const element = document.getElementById("catalog-grid-root");
  const configNode = document.getElementById("catalog-grid-config");
  if (!element || !configNode) {
    return;
  }

  let config: CatalogTableConfig;
  try {
    const parsed = JSON.parse(configNode.textContent || "{}") as Partial<CatalogTableConfig>;
    config = {
      columns: Array.isArray(parsed.columns) ? parsed.columns : [],
      rows: Array.isArray(parsed.rows) ? parsed.rows : [],
      codeField: String(parsed.codeField || ""),
      titleField: String(parsed.titleField || ""),
      matches: parsed.matches && typeof parsed.matches === "object" ? parsed.matches : {},
    };
  } catch {
    element.textContent = "بارگذاری جدول محصولات انجام نشد.";
    return;
  }

  const customerId = document.querySelector<HTMLElement>("[data-panel-cart]")?.getAttribute("data-customer-id") || "";
  createRoot(element).render(<CatalogGridApp config={config} customerId={customerId} />);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", autoMount);
} else {
  autoMount();
}
