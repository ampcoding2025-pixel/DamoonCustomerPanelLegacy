import type { ColDef, GridApi, GridReadyEvent, ICellRendererParams, IRowNode, ValueFormatterParams } from "ag-grid-community";
import { AllCommunityModule } from "ag-grid-community";
import { AgGridProvider, AgGridReact } from "ag-grid-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { CART_CHANGED, CATALOG_ITEM_PREFIX, FaNumber, QtyStepper, ReadCart, SetCartQty, type CartItem } from "./cart";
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

  return <GridQtyStepper quantity={quantity} onChange={(next) => SetCartQty(customerId, item, next)} />;
}

/** Mounts the shared typed-quantity stepper so the grid behaves exactly like the cart, search and checkout. */
function GridQtyStepper({ quantity, onChange }: { quantity: number; onChange: (next: number) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const change = useRef(onChange);
  change.current = onChange;
  useEffect(() => {
    ref.current?.replaceChildren(QtyStepper(quantity, (next) => change.current(next)));
  }, [quantity]);
  return <span className="flex h-full items-center" ref={ref} />;
}

interface FacetOption {
  value: string;
  label: string;
  count: number;
}

interface ColumnFacet {
  field: string;
  headerName: string;
  options: FacetOption[];
}

/** One filter section per table column, with the values that column actually contains. */
function columnFacets(columns: CatalogColumn[], rows: CatalogRow[]): ColumnFacet[] {
  return columns.map((column) => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const raw = row[column.field];
      const value = raw == null || raw === "" ? "" : String(raw);
      counts.set(value, (counts.get(value) || 0) + 1);
    }
    const options = [...counts.entries()]
      .map(([value, count]) => ({
        value,
        count,
        label: value === "" ? "خالی" : column.numeric ? formatNumber(value) : value,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "fa"));
    return { field: column.field, headerName: column.headerName, options };
  });
}

function ColumnFilterList({
  facets,
  picked,
  onToggle,
  onClear,
}: {
  facets: ColumnFacet[];
  picked: Record<string, string[]>;
  onToggle: (field: string, value: string) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState<Record<string, string>>({});
  const active = Object.values(picked).reduce((sum, values) => sum + values.length, 0);

  return (
    <aside className="catalog-filters" aria-label="فیلتر محصولات">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="m-0 text-[11px] font-bold tracking-wide text-muted">فیلتر</p>
          <strong className="text-sm text-brand">ستون‌های این جدول</strong>
        </div>
        {active ? (
          <button className="rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-bold text-brand hover:bg-brand hover:text-white" type="button" onClick={onClear}>
            پاک کردن
          </button>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        {facets.map((facet, index) => {
          const selected = picked[facet.field] || [];
          const needle = normalizeText(query[facet.field] || "");
          const options = needle ? facet.options.filter((option) => normalizeText(option.label).includes(needle)) : facet.options;
          return (
            <details key={facet.field} className="catalog-filter-group" defaultOpen={index < 3}>
              <summary>
                <span className="min-w-0 truncate">{facet.headerName}</span>
                <span className="catalog-filter-count">{FaNumber(selected.length || facet.options.length)}</span>
              </summary>
              {facet.options.length > 8 ? (
                <input
                  className="catalog-filter-search"
                  type="search"
                  value={query[facet.field] || ""}
                  placeholder="جستجو در این ستون"
                  aria-label={`جستجو در ${facet.headerName}`}
                  onChange={(event) => setQuery((current) => ({ ...current, [facet.field]: event.target.value }))}
                />
              ) : null}
              <ul className="catalog-filter-options">
                {options.length ? (
                  options.map((option, optionIndex) => {
                    const id = `filter-${facet.field}-${optionIndex}`;
                    const checked = selected.includes(option.value);
                    return (
                      <li key={option.value || "empty"}>
                        <label htmlFor={id}>
                          <input
                            id={id}
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggle(facet.field, option.value)}
                          />
                          <span className="min-w-0 flex-1 truncate">{option.label}</span>
                          <span className="catalog-filter-count">{FaNumber(option.count)}</span>
                        </label>
                      </li>
                    );
                  })
                ) : (
                  <li className="px-2 py-2 text-xs text-muted">موردی نیست</li>
                )}
              </ul>
            </details>
          );
        })}
      </div>
    </aside>
  );
}

function CatalogGridApp({ config, customerId }: { config: CatalogTableConfig; customerId: string }) {
  const { columns, rows, codeField, titleField, matches } = config;
  const [api, setApi] = useState<GridApi<CatalogRow> | null>(null);
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(rows.length);
  const [filtered, setFiltered] = useState(false);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const searchRef = useRef("");
  const pickedRef = useRef(picked);
  const facets = useMemo(() => columnFacets(columns, rows), [columns, rows]);
  const facetActive = Object.values(picked).some((values) => values.length > 0);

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

  const isExternalFilterPresent = useCallback(
    () => searchRef.current !== "" || Object.values(pickedRef.current).some((values) => values.length > 0),
    []
  );
  const doesExternalFilterPass = useCallback(
    (node: IRowNode<CatalogRow>) => {
      const terms = searchRef.current.split(" ").filter(Boolean);
      const text = node.data ? searchIndex.get(node.data) || "" : "";
      if (!terms.every((term) => text.includes(term))) {
        return false;
      }
      for (const [field, values] of Object.entries(pickedRef.current)) {
        if (!values.length || !node.data) {
          continue;
        }
        const raw = node.data[field];
        const value = raw == null || raw === "" ? "" : String(raw);
        if (!values.includes(value)) {
          return false;
        }
      }
      return true;
    },
    [searchIndex]
  );

  useEffect(() => {
    searchRef.current = normalizeText(search);
    api?.onFilterChanged();
  }, [search, api]);

  useEffect(() => {
    pickedRef.current = picked;
    api?.onFilterChanged();
  }, [picked, api]);

  function toggleFacet(field: string, value: string): void {
    setPicked((current) => {
      const list = current[field] || [];
      const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
      return { ...current, [field]: next };
    });
  }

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
    setPicked({});
    api?.setFilterModel(null);
    api?.onFilterChanged();
  }

  return (
    <div className="catalog-sheet">
      <div className="min-w-0 flex-1">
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
          {filtered || facetActive || search ? (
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
      <ColumnFilterList facets={facets} picked={picked} onToggle={toggleFacet} onClear={() => setPicked({})} />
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
