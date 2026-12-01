import { CART_CHANGED, CartStorageKey, QtyStepper, ReadCart, SetCartQty, type CartItem } from "./cart";

type RequestItem = {
  key: string;
  id?: string;
  title: string;
  code: string;
  unit: string;
  quantity: number;
  manual: boolean;
};

type CatalogHit = { id: string; title: string; code?: string; unit?: string; unitPrice?: number; category?: string; cells?: Record<string, string> };
type TableColumn = { key: string; label: string };

function columnKind(label: string): "qty" | "size" | "image" | "text" {
  if (/تصویر|عکس|image|photo/i.test(label)) return "image";
  if (/سایز|اندازه|ابعاد|قطر/i.test(label)) return "size";
  if (/تعداد|کارتن|بسته/i.test(label)) return "qty";
  return "text";
}

function columnClass(label: string): string {
  const kind = columnKind(label);
  if (kind === "qty") return "request-col-qty px-2 py-2.5 text-center text-sm";
  if (kind === "size") return "request-col-size px-2 py-2.5 text-center text-sm";
  if (kind === "image") return "request-col-image px-2 py-2";
  return "px-3 py-2.5 whitespace-nowrap align-top";
}

/** Submit-request page: product table, sidebar filter, and the request form. Loaded from panel.js because inline scripts are blocked. */
export function WireRequestForm(): void {
  const form = document.querySelector<HTMLFormElement>("[data-request-form]");
  if (!form) return;

  const fa = (n: number) => Number(n || 0).toLocaleString("fa-IR");
  const el = (tag: string, className: string, text?: string) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  const customerId = form.getAttribute("data-customer-id") || "";
  const STORE = "damoon.request-items." + customerId;
  const MAX_QTY = 9999;
  const MAX_MANUAL = 30;
  let items: RequestItem[] = [];
  let manualSeq = 0;
  const list = form.querySelector<HTMLElement>("[data-request-items]");
  const empty = form.querySelector<HTMLElement>("[data-request-items-empty]");
  const count = form.querySelector<HTMLElement>("[data-request-items-count]");

  const clampQty = (value: string) => {
    const n = Math.floor(Number(String(value).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))) || 0);
    return Math.min(MAX_QTY, Math.max(1, n));
  };

  const save = () => {
    try {
      window.sessionStorage.setItem(STORE, JSON.stringify(items));
    } catch {
      /* the request still submits from the hidden fields */
    }
  };

  const panel = document.querySelector<HTMLElement>("[data-request-catalog]");
  const search = panel?.querySelector<HTMLInputElement>("[data-request-catalog-search]");
  const rows = panel?.querySelector<HTMLElement>("[data-request-catalog-rows]");
  const status = panel?.querySelector<HTMLElement>("[data-request-catalog-status]");
  const scroller = panel?.querySelector<HTMLElement>("[data-request-catalog-scroll]");
  const more = panel?.querySelector<HTMLButtonElement>("[data-request-catalog-more]");
  if (!panel || !search || !rows || !status || !list || !empty || !count || !more) return;

  const head = panel.querySelector<HTMLTableRowElement>("[data-request-catalog-head]");
  let activeColumns: TableColumn[] = [
    { key: "title", label: "کالا" },
    { key: "unit", label: "واحد" },
  ];
  const columnSpan = () => activeColumns.length + 1;
  const paintHead = () => {
    if (!head) return;
    head.replaceChildren();
    for (const column of activeColumns) {
      const th = el("th", `${columnClass(column.label)} font-semibold`, column.label);
      th.setAttribute("scope", "col");
      head.append(th);
    }
    head.append(el("th", "min-w-36 px-3 py-2.5 font-semibold whitespace-nowrap", "سفارش"));
  };

  const cartLine = (product: CatalogHit): Omit<CartItem, "quantity"> => ({
    id: product.id,
    title: product.title,
    code: product.code || "",
    unit: product.unit || "",
    unitPrice: product.unitPrice || 0,
  });

  const renderRowsState = () => {
    const cart = ReadCart(customerId);
    rows.querySelectorAll<HTMLElement>("[data-product-cell]").forEach((cell) => {
      const id = cell.getAttribute("data-product-cell") || "";
      const product = shown.find((entry) => entry.id === id);
      if (!product) return;
      const quantity = cart.find((entry) => entry.id === id)?.quantity || 0;
      const line = cartLine(product);
      cell.replaceChildren();
      if (!quantity) {
        const button = el("button", "inline-flex h-8 items-center rounded-full bg-brand px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-dark", "افزودن به سبد") as HTMLButtonElement;
        button.type = "button";
        button.addEventListener("click", () => SetCartQty(customerId, line, 1));
        cell.append(button);
        return;
      }
      cell.append(QtyStepper(quantity, (next) => SetCartQty(customerId, line, next)));
    });
  };

  const renderItems = () => {
    list.replaceChildren();
    items.forEach((item) => {
      const li = el("li", "flex flex-wrap items-center gap-3 rounded-2xl bg-paper px-3 py-2.5");
      const info = el("div", "min-w-0 flex-1");
      info.append(el("p", "m-0 truncate text-sm font-semibold", item.title));
      const meta = [item.code ? "کد " + item.code : "", item.unit].filter(Boolean).join(" · ");
      const line = el("p", "mt-0.5 mb-0 text-xs text-muted", meta || " ");
      if (item.manual) line.prepend(el("span", "ml-1.5 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800", "واردشده دستی"));
      info.append(line);

      const qty = QtyStepper(item.quantity, (next) => {
        if (item.manual) {
          if (next < 1) items = items.filter((other) => other.key !== item.key);
          else item.quantity = Math.min(MAX_QTY, next);
          renderItems();
          save();
          return;
        }
        const cartLine = ReadCart(customerId).find((entry) => entry.id === item.id);
        SetCartQty(customerId, {
          id: item.id || "",
          title: item.title,
          code: item.code,
          unit: item.unit,
          unitPrice: cartLine?.unitPrice || 0,
        }, next);
      });

      const remove = el("button", "grid size-9 place-items-center rounded-full text-muted hover:bg-red-50 hover:text-red-700", "×") as HTMLButtonElement;
      remove.type = "button";
      remove.setAttribute("aria-label", "حذف " + item.title + " از درخواست");
      remove.addEventListener("click", () => {
        if (!item.manual && item.id) {
          const cartLine = ReadCart(customerId).find((entry) => entry.id === item.id);
          SetCartQty(customerId, {
            id: item.id,
            title: item.title,
            code: item.code,
            unit: item.unit,
            unitPrice: cartLine?.unitPrice || 0,
          }, 0);
          return;
        }
        items = items.filter((other) => other.key !== item.key);
        renderItems();
        save();
      });

      li.append(info, qty, remove);
      list.append(li);
    });
    empty.classList.toggle("hidden", items.length > 0);
    count.textContent = fa(items.length);
  };

  const manualTitle = form.querySelector<HTMLInputElement>("[data-manual-title]");
  const manualCode = form.querySelector<HTMLInputElement>("[data-manual-code]");
  const manualQty = form.querySelector<HTMLInputElement>("[data-manual-quantity]");
  const manualUnit = form.querySelector<HTMLInputElement>("[data-manual-unit]");
  const manualError = form.querySelector<HTMLElement>("[data-manual-error]");
  const addManual = () => {
    if (!manualTitle || !manualCode || !manualQty || !manualUnit || !manualError) return;
    const title = manualTitle.value.trim();
    const problem = !title
      ? "لطفاً نام کالا را وارد کنید."
      : items.filter((item) => item.manual).length >= MAX_MANUAL
        ? "حداکثر " + fa(MAX_MANUAL) + " کالا را می‌توانید به‌صورت دستی اضافه کنید."
        : "";
    manualError.textContent = problem;
    manualError.classList.toggle("hidden", !problem);
    if (problem) {
      manualTitle.focus();
      return;
    }
    manualSeq += 1;
    items.push({
      key: "manual:" + Date.now() + ":" + manualSeq,
      title,
      code: manualCode.value.trim(),
      unit: manualUnit.value.trim(),
      quantity: clampQty(manualQty.value),
      manual: true,
    });
    manualTitle.value = "";
    manualCode.value = "";
    manualUnit.value = "";
    manualQty.value = "1";
    renderItems();
    save();
    manualTitle.focus();
  };
  form.querySelector("[data-manual-add]")?.addEventListener("click", addManual);
  [manualTitle, manualCode, manualQty, manualUnit].forEach((input) => {
    input?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addManual();
      }
    });
  });

  const scopeLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-request-scope]"));
  const scope = { cat: "", sub: "", group: "" };
  let shown: CatalogHit[] = [];
  let page = 1;
  let query = "";
  let timer = 0;
  let request: AbortController | null = null;
  let loadSeq = 0;
  let loading = false;
  let finished = true;
  let suppressSearch = false;
  let observer: IntersectionObserver | null = null;

  const appendRows = (products: CatalogHit[]) => {
    products.forEach((product) => {
      const tr = el("tr", "border-t border-brand/10 hover:bg-brand-soft/40");
      for (const column of activeColumns) {
        const value = product.cells?.[column.key] ?? (column.key === "title" ? product.title : column.key === "unit" ? product.unit || "" : "");
        const cell = el("td", columnClass(column.label));
        const image = /^https?:\/\/\S+\.(?:png|jpe?g|webp|gif)(?:\?\S*)?$/i.test(value);
        if (image) {
          const img = document.createElement("img");
          img.className = "catalog-thumb";
          img.alt = product.title;
          img.src = value;
          cell.append(img);
        } else {
          cell.textContent = value || "—";
        }
        cell.setAttribute("data-label", column.label);
        tr.append(cell);
      }
      const action = el("td", "px-3 py-2.5");
      action.setAttribute("data-label", "سفارش");
      action.setAttribute("data-product-cell", product.id);
      tr.append(action);
      rows.append(tr);
    });
    renderRowsState();
  };

  const placeSentinel = () => {
    rows.querySelector("[data-request-catalog-sentinel]")?.remove();
    if (finished || !observer) return;
    const tr = el("tr", "");
    tr.setAttribute("data-request-catalog-sentinel", "");
    const td = el("td", "px-3 py-3 text-center text-xs text-muted", "در حال دریافت محصولات بیشتر…") as HTMLTableCellElement;
    td.colSpan = columnSpan();
    tr.append(td);
    rows.append(tr);
    observer.observe(tr);
  };

  const load = (reset: boolean) => {
    if (!reset && (loading || finished)) return;
    request?.abort();
    request = new AbortController();
    const seq = (loadSeq += 1);
    const signal = request.signal;
    loading = true;
    if (reset) {
      page = 1;
      shown = [];
      finished = false;
      observer?.disconnect();
      rows.replaceChildren();
      const tr = el("tr", "");
      const td = el("td", "px-3 py-6 text-center text-sm text-muted", "در حال دریافت محصولات…") as HTMLTableCellElement;
      td.colSpan = columnSpan();
      tr.append(td);
      rows.append(tr);
      if (scroller) scroller.scrollTop = 0;
    }
    status.textContent = "در حال دریافت محصولات…";
    const params = new URLSearchParams({ q: query, page: String(page) });
    if (scope.cat) params.set("cat", scope.cat);
    if (scope.sub) params.set("sub", scope.sub);
    if (scope.group) params.set("group", scope.group);
    fetch("/purchase-requests/catalog?" + params.toString(), { headers: { Accept: "application/json" }, credentials: "same-origin", signal })
      .then((res) => res.json().then((data) => {
        if (!res.ok || !data.ok) throw new Error(data.message || "");
        return data as { products?: CatalogHit[]; columns?: TableColumn[]; total?: number; done?: boolean };
      }))
      .then((data) => {
        if (seq !== loadSeq) return;
        if (reset) {
          activeColumns = data.columns?.length
            ? data.columns
            : [
                { key: "title", label: "کالا" },
                { key: "unit", label: "واحد" },
              ];
          paintHead();
        }
        const products = data.products || [];
        if (reset) rows.replaceChildren();
        shown = shown.concat(products);
        appendRows(products);
        const total = Number(data.total) || shown.length;
        finished = Boolean(data.done) || shown.length >= total;
        loading = false;
        status.textContent = !shown.length
          ? query
            ? "محصولی با عبارت «" + query + "» یافت نشد. می‌توانید مشخصات کالا را به‌صورت دستی وارد کنید."
            : "در این دسته محصولی نیست."
          : (query ? fa(total) + " محصول برای «" + query + "»" : fa(total) + " محصول در فهرست") +
            (total > shown.length ? " — " + fa(shown.length) + " مورد نمایش داده شده است" : "");
        more.classList.toggle("hidden", finished);
        more.classList.toggle("inline-flex", !finished);
        placeSentinel();
      })
      .catch((err: Error) => {
        if (err.name === "AbortError" || seq !== loadSeq) return;
        loading = false;
        if (reset) rows.replaceChildren();
        status.textContent = "دریافت فهرست محصولات انجام نشد. لطفاً دوباره تلاش کنید.";
      });
  };

  observer = scroller
    ? new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          if (loading || finished) return;
          page += 1;
          load(false);
        },
        { root: scroller, rootMargin: "160px" }
      )
    : null;

  const showHint = () => {
    request?.abort();
    loading = false;
    finished = true;
    rows.replaceChildren();
    shown = [];
    more.classList.add("hidden");
    more.classList.remove("inline-flex");
    status.textContent = "نام یا کد کالا را جستجو کنید، یا یک دسته را از فهرست کنار صفحه انتخاب کنید.";
  };

  const openBranch = (link: HTMLElement) => {
    let group = link.closest<HTMLElement>("[data-catalog-nav-group]");
    while (group) {
      group.classList.add("is-open");
      group.querySelector("[data-catalog-toggle]")?.setAttribute("aria-expanded", "true");
      group = group.parentElement?.closest<HTMLElement>("[data-catalog-nav-group]") || null;
    }
  };

  const selectScope = (link: HTMLAnchorElement, fromToggle: boolean) => {
    window.clearTimeout(timer);
    scopeLinks.forEach((other) => other.classList.remove("is-active"));
    link.classList.add("is-active");
    if (!fromToggle) openBranch(link);
    scope.cat = link.getAttribute("data-cat") || "";
    scope.sub = link.getAttribute("data-sub") || "";
    scope.group = link.getAttribute("data-group") || "";
    query = "";
    suppressSearch = true;
    search.value = "";
    suppressSearch = false;
    load(true);
  };

  document.querySelector("[data-catalog-sidebar]")?.addEventListener(
    "click",
    (event) => {
      const target = event.target as Element | null;
      let link = target?.closest<HTMLAnchorElement>("[data-request-scope]") || null;
      let fromToggle = false;
      if (!link) {
        const toggle = target?.closest("[data-catalog-toggle]");
        const parent = toggle?.closest(".catalog-nav-parent");
        link = parent?.querySelector<HTMLAnchorElement>("[data-request-scope]") || null;
        fromToggle = Boolean(link);
      }
      if (!link) return;
      if (!fromToggle) event.preventDefault();
      selectScope(link, fromToggle);
    },
    true
  );

  search.addEventListener("input", () => {
    if (suppressSearch) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      query = search.value.trim();
      if (!query && !scope.cat) {
        showHint();
        return;
      }
      load(true);
    }, 250);
  });
  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.preventDefault();
  });
  more.addEventListener("click", () => {
    if (loading || finished) return;
    page += 1;
    load(false);
  });

  const formError = form.querySelector<HTMLElement>("[data-request-form-error]");
  const refresh = form.querySelector("[data-captcha-refresh]");
  const image = form.querySelector<HTMLImageElement>("[data-captcha-image]");
  refresh?.addEventListener("click", () => {
    fetch("/captcha", { headers: { Accept: "application/json" }, credentials: "same-origin" })
      .then((res) => res.json())
      .then((data) => {
        if (data && data.image && image) image.src = data.image;
      })
      .catch(() => undefined);
  });

  const fileInput = form.querySelector<HTMLInputElement>("[data-request-files]");
  const fileList = form.querySelector<HTMLElement>("[data-request-file-list]");
  const paintFiles = () => {
    if (!fileList || !fileInput) return;
    fileList.replaceChildren();
    Array.from(fileInput.files || []).forEach((file) => {
      fileList.append(el("li", "rounded-xl bg-paper px-3 py-2", file.name));
    });
  };
  fileInput?.addEventListener("change", paintFiles);

  const syncFromCart = () => {
    const manuals = items.filter((item) => item.manual);
    const fromCart = ReadCart(customerId)
      .filter((entry) => entry.quantity > 0)
      .map((entry) => ({
        key: "cart:" + entry.id,
        id: entry.id,
        title: entry.title,
        code: entry.code,
        unit: entry.unit,
        quantity: entry.quantity,
        manual: false,
      }));
    items = [...fromCart, ...manuals];
    renderItems();
    renderRowsState();
  };

  form.addEventListener("submit", (event) => {
    const description = (form.querySelector<HTMLTextAreaElement>("#request-description")?.value || "").trim();
    const hasFiles = Boolean(fileInput?.files && fileInput.files.length > 0);
    const problem = !items.length && !hasFiles && description.length < 5 ? "لطفاً دست‌کم یک کالا یا فایل اضافه کنید، یا درخواست خود را در چند کلمه شرح دهید." : "";
    if (formError) {
      formError.textContent = problem;
      formError.classList.toggle("hidden", !problem);
    }
    if (problem) {
      event.preventDefault();
      return;
    }
    const itemsField = form.querySelector<HTMLInputElement>("[data-request-items-field]");
    const manualField = form.querySelector<HTMLInputElement>("[data-request-manual-field]");
    if (itemsField) itemsField.value = JSON.stringify(items.filter((item) => !item.manual).map((item) => ({ id: item.id, quantity: item.quantity })));
    if (manualField) manualField.value = JSON.stringify(items.filter((item) => item.manual).map((item) => ({ title: item.title, code: item.code, quantity: item.quantity, unit: item.unit })));
    save();
  });

  try {
    if (form.getAttribute("data-restore-items") === "1") items = JSON.parse(window.sessionStorage.getItem(STORE) || "[]") || [];
    else window.sessionStorage.removeItem(STORE);
  } catch {
    items = [];
  }
  window.addEventListener(CART_CHANGED, syncFromCart);
  window.addEventListener("storage", (event) => {
    if (event.key === CartStorageKey(customerId)) syncFromCart();
  });

  syncFromCart();
  showHint();
}
