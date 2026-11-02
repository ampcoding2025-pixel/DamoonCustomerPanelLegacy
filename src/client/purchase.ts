import { CART_CHANGED, CartMetaLine, ClearCart, FaNumber, ReadCart, WriteCart, type CartItem } from "./cart";

type CatalogProduct = {
  id: string;
  title: string;
  code: string;
  unit: string;
  unitPrice: number;
  stock: string;
};

type PurchaseHistoryItem = {
  id: string;
  title: string;
  displayCode: string;
  detailPath: string;
  createdAt: string;
  statusLabel: string;
  statusClass: string;
  items: Array<{ title: string; quantity: number; unit: string }>;
  note: string;
  attachmentCount: number;
  didarDealId: string;
  customerRating?: number | null;
  proformas?: Array<{ id: string; code: string; date: string; amountLabel: string; status: string }>;
};

function productFromCard(card: HTMLElement): CatalogProduct | null {
  const id = card.getAttribute("data-product-id") || "";
  const title = card.getAttribute("data-product-title") || "محصول";
  if (!id) {
    return null;
  }
  return {
    id,
    title,
    code: card.getAttribute("data-product-code") || "",
    unit: card.getAttribute("data-product-unit") || "",
    unitPrice: Number(card.getAttribute("data-product-price") || 0) || 0,
    stock: "",
  };
}

function metaLine(item: { code?: string; unit?: string; unitPrice?: number; stock?: string }): string {
  return CartMetaLine(item);
}

/** Binds purchase request form submit, catalog, cart, and file upload UI. */
export function WirePurchaseForm(): void {
  const pageRoot = document.querySelector<HTMLElement>("[data-purchase-page]");
  const form = document.querySelector<HTMLFormElement>("[data-purchase-form]");
  const hidden = document.querySelector<HTMLInputElement>("[data-purchase-items]");
  const cart = document.querySelector("[data-purchase-cart]");
  const empty = document.querySelector("[data-purchase-empty]");
  const list = document.querySelector("[data-purchase-list]");
  const search = document.querySelector<HTMLInputElement>("[data-purchase-search]");
  const more = document.querySelector<HTMLButtonElement>("[data-purchase-more]");
  const count = document.querySelector("[data-purchase-count]");
  const badge = document.querySelector("[data-purchase-badge]");
  const totalBox = document.querySelector("[data-purchase-total]");
  const dock = document.querySelector("[data-purchase-dock]");
  const dockLabel = document.querySelector("[data-purchase-dock-label]");
  const dockOpen = document.querySelector("[data-purchase-dock-open]");
  const formError = document.querySelector("[data-purchase-form-error]");
  const noteField = document.querySelector<HTMLTextAreaElement>("#note");
  const captchaField = document.querySelector<HTMLInputElement>("#purchase-captcha");
  const captchaImage = document.querySelector<HTMLImageElement>("[data-captcha-image]");
  const captchaRefresh = document.querySelector<HTMLButtonElement>("[data-captcha-refresh]");
  const submits = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-purchase-submit]"));
  if (!form || !hidden || !cart) {
    return;
  }

  const formEl = form;
  const itemsField = hidden;
  const cartBox = cart;
  const listBox = list;
  const customerId = pageRoot?.getAttribute("data-customer-id") || "";
  const shouldReset = Boolean(pageRoot?.hasAttribute("data-purchase-reset"));
  const items: CartItem[] = shouldReset ? [] : ReadCart(customerId);
  if (shouldReset) {
    ClearCart(customerId);
  }

  let page = 1;
  let query = "";
  let done = more?.classList.contains("hidden") ?? true;
  let loading = false;
  let loadSeq = 0;
  let timer = 0;
  let submitting = false;
  let request: AbortController | null = null;

  function qtyOf(id: string): number {
    return items.find((item) => item.id === id)?.quantity || 0;
  }

  function setQty(product: Omit<CartItem, "quantity">, quantity: number): void {
    const next = Math.min(9999, Math.max(0, Math.floor(quantity)));
    const index = items.findIndex((item) => item.id === product.id);
    if (next < 1) {
      if (index >= 0) {
        items.splice(index, 1);
      }
    } else if (index >= 0) {
      items[index].quantity = next;
      items[index].title = product.title || items[index].title;
      items[index].unitPrice = product.unitPrice || items[index].unitPrice;
      items[index].unit = product.unit || items[index].unit;
      items[index].code = product.code || items[index].code;
    } else {
      items.push({
        id: product.id,
        title: product.title,
        quantity: next,
        unitPrice: product.unitPrice,
        unit: product.unit,
        code: product.code,
      });
    }
    render();
  }

  function stepper(product: Omit<CartItem, "quantity">, quantity: number): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "flex items-center gap-1";
    const minus = document.createElement("button");
    minus.type = "button";
    minus.className = "grid size-9 place-items-center rounded-full bg-white text-lg font-bold text-brand shadow-sm hover:bg-brand-soft";
    minus.setAttribute("aria-label", "کاهش تعداد");
    minus.textContent = "−";
    minus.addEventListener("click", () => setQty(product, quantity - 1));
    const label = document.createElement("span");
    label.className = "min-w-8 text-center text-sm font-bold";
    label.textContent = FaNumber(quantity);
    const plus = document.createElement("button");
    plus.type = "button";
    plus.className = "grid size-9 place-items-center rounded-full bg-brand text-lg font-bold text-white hover:bg-brand-dark";
    plus.setAttribute("aria-label", "افزودن");
    plus.textContent = "+";
    plus.addEventListener("click", () => setQty(product, quantity + 1));
    wrap.append(minus, label, plus);
    return wrap;
  }

  function addButton(product: CatalogProduct): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "inline-flex h-10 items-center rounded-full bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark";
    button.textContent = "افزودن";
    button.addEventListener("click", () => setQty(product, 1));
    return button;
  }

  function paintCard(card: HTMLElement): void {
    const product = productFromCard(card);
    const actions = card.querySelector("[data-product-actions]");
    if (!product || !actions) {
      return;
    }
    const quantity = qtyOf(product.id);
    card.classList.toggle("ring-1", quantity > 0);
    card.classList.toggle("ring-brand/20", quantity > 0);
    card.classList.toggle("bg-brand-soft", quantity > 0);
    card.classList.toggle("bg-paper", quantity < 1);
    actions.replaceChildren(quantity > 0 ? stepper(product, quantity) : addButton(product));
  }

  function paintList(): void {
    listBox?.querySelectorAll<HTMLElement>("[data-product-card]").forEach((card) => paintCard(card));
  }

  function canSubmit(): boolean {
    const note = (noteField?.value || "").trim();
    return items.length > 0 || note.length > 0;
  }

  function updateSubmitState(): void {
    const allowed = canSubmit();
    submits.forEach((button) => {
      if (button.hasAttribute("form") && !button.getAttribute("form")) {
        button.setAttribute("form", formEl.id || "purchase-form");
      }
      button.disabled = !allowed;
    });
  }

  function renderCart(): void {
    itemsField.value = JSON.stringify(items.map((item) => ({ id: item.id, quantity: item.quantity })));
    WriteCart(customerId, items);
    cartBox.replaceChildren();
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "rounded-2xl bg-paper px-3 py-3";
      const top = document.createElement("div");
      top.className = "flex items-start justify-between gap-3";
      const copy = document.createElement("div");
      copy.className = "min-w-0";
      const title = document.createElement("p");
      title.className = "m-0 text-sm font-semibold";
      title.textContent = item.title;
      const meta = document.createElement("p");
      meta.className = "mt-1 mb-0 text-xs text-muted";
      meta.textContent = metaLine(item);
      copy.append(title, meta);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-xs font-semibold text-red-600 hover:text-red-700";
      remove.textContent = "حذف";
      remove.addEventListener("click", () => setQty(item, 0));
      top.append(copy, remove);
      const bottom = document.createElement("div");
      bottom.className = "mt-3 flex items-center justify-between gap-3";
      const lineTotal = document.createElement("span");
      lineTotal.className = "text-xs font-semibold text-brand";
      lineTotal.textContent = item.unitPrice ? `${FaNumber(item.unitPrice * item.quantity)} ریال` : "قیمت توافقی";
      bottom.append(stepper(item, item.quantity), lineTotal);
      row.append(top, bottom);
      cartBox.appendChild(row);
    });

    const countValue = items.reduce((sum, item) => sum + item.quantity, 0);
    const money = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    empty?.classList.toggle("hidden", items.length > 0);
    if (badge) {
      badge.textContent = FaNumber(countValue);
    }
    if (totalBox) {
      totalBox.classList.toggle("hidden", items.length === 0);
      totalBox.textContent = money > 0 ? `جمع تقریبی: ${FaNumber(money)} ریال` : items.length ? "قیمت این سفارش پس از بررسی کارشناس اعلام می‌شود." : "";
    }
    if (dock) {
      dock.classList.toggle("hidden", items.length === 0);
    }
    if (dockLabel) {
      dockLabel.textContent = items.length ? `${FaNumber(items.length)} قلم · ${FaNumber(countValue)} عدد` : "خالی";
    }
    updateSubmitState();
  }

  function render(): void {
    renderCart();
    paintList();
  }

  function emptyCatalog(message: string, hint: string): void {
    if (!listBox) {
      return;
    }
    const box = document.createElement("div");
    box.className = "rounded-[24px] bg-paper px-5 py-10 text-center";
    box.dataset.purchaseEmptyCatalog = "";
    const title = document.createElement("p");
    title.className = "m-0 font-semibold";
    title.textContent = message;
    const body = document.createElement("p");
    body.className = "mt-2 mb-0 text-sm text-muted";
    body.textContent = hint;
    box.append(title, body);
    listBox.replaceChildren(box);
  }

  function appendProducts(products: CatalogProduct[]): void {
    if (!listBox) {
      return;
    }
    listBox.querySelector("[data-purchase-empty-catalog]")?.remove();
    products.forEach((item) => {
      if (listBox.querySelector(`[data-product-card][data-product-id="${CSS.escape(item.id)}"]`)) {
        return;
      }
      const card = document.createElement("article");
      card.className = "flex flex-wrap items-center gap-3 rounded-3xl bg-paper px-4 py-3";
      card.dataset.productCard = "";
      card.dataset.productId = item.id;
      card.dataset.productTitle = item.title;
      card.dataset.productCode = item.code;
      card.dataset.productUnit = item.unit;
      card.dataset.productPrice = String(item.unitPrice || 0);
      const copy = document.createElement("div");
      copy.className = "min-w-0 flex-1";
      const title = document.createElement("p");
      title.className = "m-0 font-semibold";
      title.textContent = item.title;
      const meta = document.createElement("p");
      meta.className = "mt-1 mb-0 text-xs text-muted";
      meta.textContent = metaLine(item);
      copy.append(title, meta);
      const actions = document.createElement("div");
      actions.className = "flex shrink-0 items-center";
      actions.dataset.productActions = "";
      card.append(copy, actions);
      listBox.appendChild(card);
      paintCard(card);
    });
  }

  function setCount(total: number, searching: boolean): void {
    if (!count) {
      return;
    }
    if (searching) {
      count.textContent = "در حال جستجو…";
      return;
    }
    if (!total) {
      count.textContent = query ? "محصولی با این جستجو یافت نشد." : "عبارت دیگری را امتحان کنید یا کد کالا را جستجو کنید.";
      return;
    }
    count.textContent = query
      ? `${FaNumber(total)} محصول برای «${query}» یافت شد.`
      : `${FaNumber(total)} محصول در فهرست موجود است. برای یافتن سریع‌تر، نام یا کد کالا را جستجو کنید.`;
  }

  async function loadPage(nextPage: number, replace: boolean): Promise<void> {
    if (!listBox || (loading && !replace)) {
      return;
    }
    request?.abort();
    const seq = (loadSeq += 1);
    loading = true;
    const controller = new AbortController();
    request = controller;
    if (replace) {
      setCount(0, true);
    }
    if (more) {
      more.disabled = true;
      more.textContent = "در حال بارگذاری…";
    }
    try {
      const params = new URLSearchParams();
      if (query) {
        params.set("q", query);
      }
      params.set("page", String(nextPage));
      const res = await fetch(`/purchase-requests/catalog?${params.toString()}`, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        products?: CatalogProduct[];
        page?: number;
        total?: number;
        done?: boolean;
        message?: string;
      };
      if (seq !== loadSeq) {
        return;
      }
      if (!res.ok || !payload.ok) {
        throw new Error(payload.message || "دریافت فهرست محصولات انجام نشد. لطفاً دوباره تلاش کنید.");
      }
      page = Number(payload.page) || nextPage;
      done = Boolean(payload.done);
      const products = payload.products || [];
      if (replace) {
        listBox.replaceChildren();
      }
      if (!products.length && (replace || !listBox.querySelector("[data-product-card]"))) {
        emptyCatalog(
          query ? "محصولی با این جستجو یافت نشد" : "محصولی یافت نشد",
          query ? "عبارت دیگری را امتحان کنید یا کد کالا را جستجو کنید." : "عبارت دیگری را امتحان کنید یا کد کالا را جستجو کنید."
        );
      } else {
        appendProducts(products);
      }
      setCount(Number(payload.total) || 0, false);
      paintList();
      if (more) {
        more.classList.toggle("hidden", done);
        more.disabled = false;
        more.textContent = "محصولات بیشتر";
      }
    } catch (err) {
      if ((err as { name?: string }).name === "AbortError" || seq !== loadSeq) {
        return;
      }
      setCount(0, false);
      if (replace) {
        emptyCatalog("فهرست محصولات دریافت نشد", err instanceof Error ? err.message : "لطفاً کمی بعد دوباره تلاش کنید.");
      }
      if (more) {
        more.disabled = false;
        more.textContent = "تلاش مجدد";
      }
    } finally {
      if (seq === loadSeq) {
        loading = false;
      }
    }
  }

  listBox?.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-add-product]");
    const card = button?.closest<HTMLElement>("[data-product-card]");
    if (!card) {
      return;
    }
    const product = productFromCard(card);
    if (product) {
      setQty(product, 1);
    }
  });

  search?.addEventListener("input", () => {
    if (timer) {
      window.clearTimeout(timer);
    }
    timer = window.setTimeout(() => {
      query = (search.value || "").trim();
      page = 1;
      done = false;
      void loadPage(1, true);
    }, 280);
  });

  search?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (timer) {
        window.clearTimeout(timer);
      }
      query = (search.value || "").trim();
      page = 1;
      done = false;
      void loadPage(1, true);
    }
  });

  more?.addEventListener("click", () => {
    if (!done) {
      void loadPage(page + 1, false);
    }
  });

  dockOpen?.addEventListener("click", () => {
    document.getElementById("purchase-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  async function refreshCaptcha(): Promise<void> {
    if (!captchaImage) {
      return;
    }
    try {
      const response = await fetch("/captcha", { headers: { Accept: "application/json" } });
      if (!response.ok) {
        return;
      }
      const data = (await response.json()) as { image?: string };
      if (data.image) {
        captchaImage.src = data.image;
      }
    } catch {
      // ignore refresh errors
    }
  }

  captchaRefresh?.addEventListener("click", () => {
    void refreshCaptcha();
  });

  function setFormError(message: string, kind: "error" | "ok" = "error"): void {
    if (!formError) {
      return;
    }
    formError.textContent = message;
    formError.classList.toggle("hidden", !message);
    formError.classList.toggle("bg-red-50", kind === "error");
    formError.classList.toggle("text-red-700", kind === "error");
    formError.classList.toggle("bg-emerald-50", kind === "ok");
    formError.classList.toggle("text-emerald-800", kind === "ok");
  }

  noteField?.addEventListener("input", () => {
    updateSubmitState();
  });

  formEl.addEventListener("submit", (event) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    if (!canSubmit()) {
      setFormError("لطفاً دست‌کم یک کالا انتخاب کنید یا توضیحی بنویسید.");
      return;
    }

    submitting = true;
    const idleLabels = submits.map((button) => button.textContent || "ثبت سفارش");
    submits.forEach((button) => {
      button.disabled = true;
      button.textContent = "در حال ارسال…";
    });
    setFormError("");

    const body = new FormData();
    body.set("items", itemsField.value);
    body.set("note", noteField?.value || "");
    body.set("captcha", captchaField?.value || "");

    void (async () => {
      try {
        const res = await fetch("/checkout", {
          method: "POST",
          headers: { Accept: "application/json" },
          body,
        });
        const payload = (await res.json()) as {
          ok?: boolean;
          message?: string;
          captchaImage?: string;
        };
        if (!res.ok || !payload.ok) {
          if (payload.captchaImage && captchaImage) {
            captchaImage.src = payload.captchaImage;
          } else {
            await refreshCaptcha();
          }
          if (captchaField) {
            captchaField.value = "";
          }
          throw new Error("fail");
        }

        ClearCart(customerId);
        items.splice(0, items.length);
        if (noteField) {
          noteField.value = "";
        }
        if (captchaField) {
          captchaField.value = "";
        }
        render();
        await refreshCaptcha();
        setFormError("سفارش شما با موفقیت ثبت شد. همکاران ما به‌زودی با شما تماس خواهند گرفت.", "ok");
      } catch {
        setFormError("ثبت سفارش انجام نشد. لطفاً چند دقیقه دیگر دوباره تلاش کنید.");
      } finally {
        submitting = false;
        submits.forEach((button, index) => {
          button.textContent = idleLabels[index];
        });
        updateSubmitState();
      }
    })();
  });

  if (!formEl.id) {
    formEl.id = "purchase-form";
  }
  submits.forEach((button) => {
    if (button.hasAttribute("form")) {
      button.setAttribute("form", formEl.id);
    }
  });

  window.addEventListener(CART_CHANGED, () => {
    const next = ReadCart(customerId);
    items.splice(0, items.length, ...next);
    render();
  });

  render();
}

/** Loads paged purchase history on the سوابق خرید page. */
export function WirePurchaseHistory(): void {
  const historyList = document.querySelector<HTMLElement>("[data-purchase-history-list]");
  const historyEmpty = document.querySelector<HTMLElement>("[data-purchase-history-empty]");
  const historyStatus = document.querySelector<HTMLElement>("[data-purchase-history-status]");
  const historyPager = document.querySelector<HTMLElement>("[data-purchase-history-pager]");
  const historyPageLabel = document.querySelector<HTMLElement>("[data-purchase-history-page-label]");
  const historyPrev = document.querySelector<HTMLButtonElement>("[data-purchase-history-prev]");
  const historyNext = document.querySelector<HTMLButtonElement>("[data-purchase-history-next]");
  const historySection = document.querySelector<HTMLElement>("[data-purchase-history]");
  if (!historyList) {
    return;
  }

  let historyPage = Math.max(1, Number(historySection?.getAttribute("data-history-page") || 1) || 1);
  let historyPageCount = Math.max(1, Number(historySection?.getAttribute("data-history-page-count") || 1) || 1);
  let historyTotal = Math.max(0, Number(historySection?.getAttribute("data-history-total") || 0) || 0);

  function formatHistoryTime(value: string): string {
    if (!value) {
      return "";
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("fa-IR");
  }

  function setHistoryStatus(message: string): void {
    if (!historyStatus) {
      return;
    }
    historyStatus.textContent = message;
    historyStatus.classList.toggle("hidden", !message);
  }

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    node.className = className;
    if (text) {
      node.textContent = text;
    }
    return node;
  }

  /** Request card: summary, items preview and the proformas issued for it (each opens the proforma sheet). */
  function buildHistoryItem(item: PurchaseHistoryItem): HTMLElement {
    const card = el("article", "request-card rounded-[26px] border border-brand/10 bg-white p-5 shadow-[0_10px_28px_rgba(18,50,116,0.07)]");
    const proformas = item.proformas || [];

    const head = el("div", "flex flex-wrap items-start justify-between gap-3");
    const titleBox = el("div", "min-w-0");
    if (item.displayCode) {
      titleBox.append(el("span", "mb-1.5 inline-flex h-6 items-center rounded-full bg-brand-soft px-2.5 text-[11px] font-bold text-brand", `کد ${item.displayCode}`));
    }
    const title = el("a", "block text-base font-bold text-ink no-underline hover:text-brand", item.title);
    title.href = item.detailPath;
    const rating = Number(item.customerRating) || 0;
    const ratingLabel = rating >= 1 && rating <= 5 ? ` · ${"★".repeat(rating)}${"☆".repeat(5 - rating)}` : "";
    titleBox.append(title, el("p", "mt-1 mb-0 text-xs text-muted", `${formatHistoryTime(item.createdAt)}${ratingLabel}`));
    head.append(titleBox, el("span", `inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-bold ${item.statusClass}`, item.statusLabel));

    const stats = el("div", "mt-4 grid grid-cols-3 gap-2");
    const stat = (value: number, label: string, tone: string) => {
      const box = el("div", `rounded-2xl px-3 py-2.5 text-center ${tone}`);
      box.append(el("strong", "block text-lg leading-6", FaNumber(value)), el("span", "block text-[11px] font-medium opacity-80", label));
      return box;
    };
    stats.append(
      stat(item.items.length, "قلم کالا", "bg-paper text-ink"),
      stat(proformas.length, "پیش‌فاکتور", proformas.length ? "bg-amber-50 text-amber-800" : "bg-paper text-muted"),
      stat(item.attachmentCount || 0, "پیوست", "bg-paper text-ink")
    );
    card.append(head, stats);

    if (item.items.length) {
      const list = el("ul", "mt-4 mb-0 list-none space-y-1.5 p-0 text-sm");
      item.items.slice(0, 3).forEach((line) => {
        const row = el("li", "flex items-center justify-between gap-3 text-ink/85");
        row.append(el("span", "min-w-0 truncate", line.title), el("span", "shrink-0 text-xs font-semibold text-muted", `${FaNumber(line.quantity)}${line.unit ? ` ${line.unit}` : ""}`));
        list.append(row);
      });
      if (item.items.length > 3) {
        list.append(el("li", "text-xs text-muted", `و ${FaNumber(item.items.length - 3)} قلم دیگر`));
      }
      card.append(list);
    }

    if (item.note) {
      card.append(el("p", "mt-3 mb-0 line-clamp-2 rounded-2xl bg-paper px-3 py-2 text-sm text-muted", item.note));
    }

    const docs = el("div", "mt-4 border-t border-brand/10 pt-4");
    if (proformas.length) {
      docs.append(el("p", "mt-0 mb-2 text-xs font-bold text-brand", "پیش‌فاکتورهای صادرشده"));
      const list = el("div", "space-y-2");
      proformas.forEach((doc) => {
        const row = el("a", "flex items-center justify-between gap-3 rounded-2xl bg-amber-50/60 px-3 py-2.5 text-ink no-underline hover:bg-amber-50");
        row.href = `/proformas/${encodeURIComponent(doc.id)}`;
        const left = el("span", "min-w-0");
        left.append(el("span", "block truncate text-sm font-semibold", `پیش‌فاکتور ${doc.code || ""}`.trim()), el("span", "block text-[11px] text-muted", [doc.date, doc.status].filter(Boolean).join(" · ")));
        row.append(left, el("span", "shrink-0 text-sm font-bold text-brand", doc.amountLabel));
        list.append(row);
      });
      docs.append(list);
    } else {
      docs.append(el("p", "m-0 text-xs text-muted", "هنوز پیش‌فاکتوری برای این درخواست صادر نشده است."));
    }
    const more = el("a", "mt-3 inline-flex h-9 items-center rounded-full bg-brand px-4 text-xs font-semibold text-white no-underline hover:bg-brand-dark", "جزئیات درخواست");
    more.href = item.detailPath;
    docs.append(more);
    card.append(docs);

    return card;
  }

  function renderHistoryPager(page: number, pageCount: number, total: number): void {
    historyPage = page;
    historyPageCount = pageCount;
    historyTotal = total;

    if (historyPageLabel) {
      const totalLabel = total ? ` · ${FaNumber(total)} درخواست` : "";
      historyPageLabel.textContent = `صفحه ${FaNumber(page)} از ${FaNumber(pageCount)}${totalLabel}`;
    }

    if (historyPager) {
      historyPager.classList.toggle("hidden", pageCount <= 1);
    }
    if (historyPrev) {
      historyPrev.disabled = page <= 1;
    }
    if (historyNext) {
      historyNext.disabled = page >= pageCount;
    }
  }

  function renderHistory(rows: PurchaseHistoryItem[], page = historyPage, pageCount = historyPageCount, total = historyTotal): void {
    historyList?.replaceChildren();
    rows.forEach((item) => {
      historyList?.append(buildHistoryItem(item));
    });
    historyEmpty?.classList.toggle("hidden", rows.length > 0);
    renderHistoryPager(page, pageCount, total);
  }

  async function loadHistory(page = historyPage): Promise<void> {
    setHistoryStatus("در حال بارگذاری درخواست‌ها…");

    try {
      const params = new URLSearchParams({ page: String(page) });
      const res = await fetch(`/purchase-requests/history?${params.toString()}`, { headers: { Accept: "application/json" } });
      const payload = (await res.json()) as {
        ok?: boolean;
        message?: string;
        requests?: PurchaseHistoryItem[];
        total?: number;
        page?: number;
        pageCount?: number;
      };
      if (!res.ok || !payload.ok || !Array.isArray(payload.requests)) {
        throw new Error(payload.message || "دریافت اطلاعات انجام نشد. لطفاً دوباره تلاش کنید.");
      }
      renderHistory(
        payload.requests,
        Number(payload.page) || page,
        Number(payload.pageCount) || 1,
        Number(payload.total) || payload.requests.length
      );
      setHistoryStatus("");
    } catch (err) {
      setHistoryStatus(err instanceof Error ? err.message : "دریافت اطلاعات انجام نشد. لطفاً دوباره تلاش کنید.");
    }
  }

  renderHistoryPager(historyPage, historyPageCount, historyTotal);

  historyPrev?.addEventListener("click", () => {
    if (historyPage > 1) {
      void loadHistory(historyPage - 1);
    }
  });
  historyNext?.addEventListener("click", () => {
    if (historyPage < historyPageCount) {
      void loadHistory(historyPage + 1);
    }
  });
  void loadHistory();
}

/** Binds customer star-rating and review form on purchase detail pages. */
export function WirePurchaseReview(): void {
  const root = document.querySelector<HTMLElement>("[data-purchase-review]");
  if (!root) {
    return;
  }

  const endpoint = String(root.dataset.reviewEndpoint || "").trim();
  const form = root.querySelector<HTMLFormElement>("[data-review-form]");
  const done = root.querySelector<HTMLElement>("[data-review-done]");
  const ratingInput = root.querySelector<HTMLInputElement>("[data-review-rating]");
  const commentField = root.querySelector<HTMLTextAreaElement>("[data-review-comment]");
  const submitButton = root.querySelector<HTMLButtonElement>("[data-review-submit]");
  const statusEl = root.querySelector<HTMLElement>("[data-review-status]");
  const starButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-review-star]"));

  if (!endpoint || !form || !done || !ratingInput || !submitButton) {
    return;
  }

  const ratingField = ratingInput;
  const submitBtn = submitButton;

  let selectedRating = 0;
  let submitting = false;

  function setStatus(message: string, kind: "error" | "success" | ""): void {
    if (!statusEl) {
      return;
    }
    statusEl.textContent = message;
    statusEl.classList.toggle("hidden", !message);
    statusEl.dataset.kind = kind;
  }

  function renderStars(): void {
    starButtons.forEach((button) => {
      const value = Number(button.dataset.reviewStar) || 0;
      const active = value > 0 && value <= selectedRating;
      button.dataset.active = active ? "true" : "false";
      button.setAttribute("aria-checked", active ? "true" : "false");
    });
    ratingField.value = selectedRating > 0 ? String(selectedRating) : "";
    submitBtn.disabled = submitting || selectedRating < 1;
  }

  starButtons.forEach((button) => {
    button.addEventListener("click", () => {
      selectedRating = Number(button.dataset.reviewStar) || 0;
      renderStars();
      setStatus("", "");
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (submitting || selectedRating < 1) {
      return;
    }

    submitting = true;
    renderStars();
    setStatus("", "");
    submitBtn.textContent = "در حال ثبت…";

    void (async () => {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            rating: selectedRating,
            review: commentField?.value.trim() || "",
          }),
        });
        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          rating?: number;
          review?: string;
        } | null;

        if (!res.ok || !payload?.ok) {
          throw new Error(payload?.message || "ثبت امتیاز انجام نشد.");
        }

        const rating = Number(payload.rating) || selectedRating;
        const review = String(payload.review || commentField?.value || "").trim();
        const starsHost = done.querySelector("p.text-2xl");
        if (starsHost) {
          starsHost.textContent = "★".repeat(rating) + "☆".repeat(5 - rating);
        }
        const scoreHost = done.querySelector("p.text-sm.font-semibold");
        if (scoreHost) {
          scoreHost.textContent = `${rating.toLocaleString("fa-IR")} از ۵`;
        }

        let reviewParagraph = done.querySelector<HTMLParagraphElement>("[data-review-text]");
        if (review) {
          if (!reviewParagraph) {
            reviewParagraph = document.createElement("p");
            reviewParagraph.className = "mt-3 mb-0 whitespace-pre-wrap text-sm leading-6 text-ink/80";
            reviewParagraph.dataset.reviewText = "true";
            const hint = done.querySelector("p.text-xs.text-muted");
            done.insertBefore(reviewParagraph, hint);
          }
          reviewParagraph.textContent = review;
        } else if (reviewParagraph) {
          reviewParagraph.remove();
        }

        form.classList.add("hidden");
        done.classList.remove("hidden");
        setStatus(payload.message || "از شما سپاسگزاریم؛ امتیازتان ثبت شد.", "success");
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "ثبت امتیاز انجام نشد.", "error");
      } finally {
        submitting = false;
        submitBtn.textContent = "ثبت امتیاز";
        renderStars();
      }
    })();
  });

  renderStars();
}
