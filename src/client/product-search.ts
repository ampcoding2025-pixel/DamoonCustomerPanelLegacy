import { CART_CHANGED, FaNumber, ReadCart, SetCartQty, type CartItem } from "./cart";

type Product = Omit<CartItem, "quantity"> & { stock?: string };
type SearchReply = { ok?: boolean; message?: string; products?: Product[]; total?: number };

export const DEAL_ADD_PRODUCT = "damoon-deal-add-product";

const MIN_CHARS = 2;
const LIMIT = 8;

/** Header search: live product results from our product database, selectable in place. */
export function WireProductSearch(): void {
  const form = document.querySelector<HTMLFormElement>("[data-panel-search-form]");
  const input = document.querySelector<HTMLInputElement>("[data-panel-search]");
  const panel = document.querySelector<HTMLElement>("[data-product-search-panel]");
  const endpoint = form?.getAttribute("data-search-endpoint") || "";
  if (!form || !input || !panel || !endpoint) {
    return;
  }

  const customerId = form.getAttribute("data-customer-id") || "";
  // Full results page (customers and developers); empty for roles without the catalog.
  const resultsUrl = form.getAttribute("data-results-url") || "";
  const resultsHref = (query: string) => `${resultsUrl}?${new URLSearchParams({ q: query }).toString()}`;
  const dealPage = () => Boolean(document.querySelector("[data-deal-page]"));
  let products: Product[] = [];
  let active = -1;
  let timer = 0;
  let request: AbortController | null = null;
  let lastQuery = "";

  function setOpen(open: boolean): void {
    panel!.classList.toggle("hidden", !open);
    input!.setAttribute("aria-expanded", open ? "true" : "false");
    if (!open) {
      setActive(-1);
    }
  }

  function setActive(index: number): void {
    active = index;
    const options = Array.from(panel!.querySelectorAll<HTMLElement>("[role=option]"));
    options.forEach((option, i) => {
      const on = i === index;
      option.setAttribute("aria-selected", on ? "true" : "false");
      option.classList.toggle("bg-brand-soft", on);
      if (on) {
        option.scrollIntoView({ block: "nearest" });
      }
    });
    if (index >= 0 && options[index]) {
      input!.setAttribute("aria-activedescendant", options[index].id);
    } else {
      input!.removeAttribute("aria-activedescendant");
    }
  }

  function message(text: string, tone: "muted" | "error" = "muted"): void {
    products = [];
    const p = document.createElement("p");
    p.className = `m-0 px-4 py-5 text-center text-sm ${tone === "error" ? "text-red-700" : "text-muted"}`;
    p.setAttribute("role", "status");
    p.textContent = text;
    panel!.replaceChildren(p);
    setOpen(true);
  }

  /** Title with the searched term emphasised (text nodes only, never innerHTML). */
  function highlighted(title: string, query: string): HTMLElement {
    const el = document.createElement("span");
    el.className = "line-clamp-2 text-sm font-semibold text-ink";
    const at = query ? title.toLowerCase().indexOf(query.toLowerCase()) : -1;
    if (at < 0) {
      el.textContent = title;
      return el;
    }
    const mark = document.createElement("mark");
    mark.className = "rounded bg-amber-100 px-0.5 text-ink";
    mark.textContent = title.slice(at, at + query.length);
    el.append(title.slice(0, at), mark, title.slice(at + query.length));
    return el;
  }

  function pill(label: string, onClick: () => void, primary = true): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.tabIndex = -1;
    button.className = primary
      ? "inline-flex h-9 shrink-0 items-center rounded-full bg-brand px-3.5 text-xs font-semibold text-white hover:bg-brand-dark"
      : "inline-flex h-9 shrink-0 items-center rounded-full bg-brand-soft px-3.5 text-xs font-semibold text-brand hover:bg-line";
    button.textContent = label;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      onClick();
    });
    return button;
  }

  function stepper(product: Product, quantity: number): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "flex shrink-0 items-center gap-1";
    const step = (delta: number, label: string, text: string, cls: string) => {
      const b = document.createElement("button");
      b.type = "button";
      b.tabIndex = -1;
      b.className = `grid size-9 place-items-center rounded-full text-base font-bold ${cls}`;
      b.setAttribute("aria-label", label);
      b.textContent = text;
      b.addEventListener("click", (event) => {
        event.stopPropagation();
        SetCartQty(customerId, product, quantity + delta);
      });
      return b;
    };
    const count = document.createElement("span");
    count.className = "min-w-7 text-center text-sm font-bold text-brand";
    count.textContent = FaNumber(quantity);
    wrap.append(step(-1, "کاهش تعداد", "−", "bg-brand-soft text-brand hover:bg-line"), count, step(1, "افزودن", "+", "bg-brand text-white hover:bg-brand-dark"));
    return wrap;
  }

  /** The primary action for the current role and page. */
  function select(product: Product): void {
    if (customerId) {
      const inCart = ReadCart(customerId).find((item) => item.id === product.id)?.quantity || 0;
      SetCartQty(customerId, product, inCart + 1);
      return;
    }
    if (dealPage()) {
      document.dispatchEvent(new CustomEvent<Product>(DEAL_ADD_PRODUCT, { detail: product }));
      flash(product.id, "به معامله اضافه شد");
      return;
    }
    const code = product.code || product.title;
    void navigator.clipboard?.writeText(code).then(
      () => flash(product.id, "کد کالا کپی شد"),
      () => flash(product.id, code)
    );
  }

  function flash(id: string, text: string): void {
    const slot = panel!.querySelector<HTMLElement>(`[data-search-action="${CSS.escape(id)}"]`);
    if (!slot) return;
    const note = document.createElement("span");
    note.className = "text-xs font-semibold text-emerald-700";
    note.setAttribute("role", "status");
    note.textContent = text;
    slot.replaceChildren(note);
    window.setTimeout(() => render(lastQuery), 1400);
  }

  function actionFor(product: Product): HTMLElement {
    if (customerId) {
      const quantity = ReadCart(customerId).find((item) => item.id === product.id)?.quantity || 0;
      return quantity > 0 ? stepper(product, quantity) : pill("افزودن به سبد", () => select(product));
    }
    return dealPage() ? pill("افزودن به معامله", () => select(product)) : pill("کپی کد", () => select(product), false);
  }

  function render(query: string, total = products.length): void {
    if (!products.length) {
      message(`محصولی برای «${query}» یافت نشد. لطفاً نام دیگری یا کد کالا را امتحان کنید.`);
      return;
    }
    const keep = active;
    const head = document.createElement("p");
    head.className = "m-0 border-b border-brand/10 px-4 py-2 text-[11px] font-bold text-muted";
    const more = total > products.length;
    head.textContent = more
      ? resultsUrl
        ? `${FaNumber(products.length)} نتیجه نخست از ${FaNumber(total)} نتیجه`
        : `${FaNumber(products.length)} نتیجه از ${FaNumber(total)} — برای نتایج دقیق‌تر، عبارت جستجو را کامل‌تر کنید`
      : `${FaNumber(products.length)} محصول`;

    const list = document.createElement("ul");
    list.className = "m-0 max-h-[min(60vh,26rem)] list-none overflow-y-auto p-1.5";
    products.forEach((product, index) => {
      const li = document.createElement("li");
      li.id = `product-search-option-${index}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", "false");
      li.className = "flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-brand-soft";
      li.addEventListener("mousemove", () => active !== index && setActive(index));
      // stopPropagation: select() re-renders the list, so the detached target would look like an outside click.
      li.addEventListener("click", (event) => {
        event.stopPropagation();
        select(product);
      });

      const copy = document.createElement("span");
      copy.className = "min-w-0 flex-1";
      const meta = document.createElement("span");
      meta.className = "mt-0.5 block truncate text-xs text-muted";
      meta.textContent = [
        product.code ? `کد ${product.code}` : "",
        product.unitPrice ? `${FaNumber(product.unitPrice)} ریال` : "قیمت توافقی",
        product.unit,
        product.stock ? `موجودی ${product.stock}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      copy.append(highlighted(product.title, query), meta);

      const action = document.createElement("span");
      action.setAttribute("data-search-action", product.id);
      action.append(actionFor(product));
      li.append(copy, action);
      list.append(li);
    });

    panel!.replaceChildren(head, list);
    if (more && resultsUrl) {
      const all = document.createElement("a");
      all.className = "flex items-center justify-center gap-2 border-t border-brand/10 bg-brand-soft/60 px-4 py-3 text-sm font-bold text-brand no-underline hover:bg-brand-soft";
      all.href = resultsHref(query);
      all.textContent = `مشاهده همه ${FaNumber(total)} نتیجه`;
      panel!.append(all);
    }
    setOpen(true);
    setActive(Math.min(keep, products.length - 1));
  }

  async function search(query: string): Promise<void> {
    request?.abort();
    request = new AbortController();
    lastQuery = query;
    message("در حال جستجو…");
    try {
      const params = new URLSearchParams({ q: query, page: "1" });
      const res = await fetch(`${endpoint}?${params.toString()}`, { headers: { Accept: "application/json" }, signal: request.signal });
      const payload = (await res.json()) as SearchReply;
      if (!res.ok || !payload.ok) {
        message(payload.message || "جستجوی محصولات انجام نشد. لطفاً دوباره تلاش کنید.", "error");
        return;
      }
      products = (payload.products || []).slice(0, LIMIT);
      active = -1;
      render(query, payload.total || products.length);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        message("ارتباط با سرور برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.", "error");
      }
    }
  }

  input.addEventListener("input", () => {
    window.clearTimeout(timer);
    const query = input.value.trim();
    if (query.length < MIN_CHARS) {
      request?.abort();
      setOpen(false);
      return;
    }
    timer = window.setTimeout(() => void search(query), 250);
  });

  input.addEventListener("focus", () => {
    if (input.value.trim().length >= MIN_CHARS && panel.childElementCount) {
      setOpen(true);
    }
  });

  input.addEventListener("keydown", (event) => {
    const open = !panel.classList.contains("hidden");
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!open || !products.length) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((active + step + products.length) % products.length);
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      select(products[active]);
    }
  });

  // Enter with no highlighted option opens the full results page; without one (staff) it stays in place.
  form.addEventListener("submit", (event) => {
    const query = input.value.trim();
    if (!resultsUrl || query.length < MIN_CHARS) {
      event.preventDefault();
    }
  });

  document.addEventListener("click", (event) => {
    if (!form.contains(event.target as Node)) {
      setOpen(false);
    }
  });

  // Keep steppers in sync when the header cart (or another tab) changes quantities.
  window.addEventListener(CART_CHANGED, () => {
    if (!panel.classList.contains("hidden") && products.length) {
      render(lastQuery);
    }
  });
}
