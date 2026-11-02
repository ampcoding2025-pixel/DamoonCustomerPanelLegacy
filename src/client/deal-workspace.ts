import { DEAL_ADD_PRODUCT } from "./product-search";

type CatalogProduct = {
  id: string;
  title: string;
  code: string;
  unit: string;
  unitPrice: number;
};

type CartItem = {
  id: string;
  title: string;
  quantity: number;
  unitPrice: number;
  unit: string;
  code: string;
};

function fa(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString("fa-IR");
}

function readInitialItems(): CartItem[] {
  const node = document.querySelector<HTMLElement>("[data-deal-items]");
  if (!node) {
    return [];
  }
  try {
    const parsed = JSON.parse(node.textContent || "[]") as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((row) => {
        const record = row && typeof row === "object" ? (row as Record<string, unknown>) : {};
        const id = String(record.id || "").trim();
        const quantity = Math.min(9999, Math.max(1, Math.floor(Number(record.quantity) || 0)));
        if (!id || !quantity) {
          return null;
        }
        return {
          id,
          title: String(record.title || "محصول").trim() || "محصول",
          quantity,
          unitPrice: Number(record.unitPrice) || 0,
          unit: String(record.unit || ""),
          code: String(record.code || ""),
        };
      })
      .filter((item): item is CartItem => Boolean(item));
  } catch {
    return [];
  }
}

function itemsPayload(items: CartItem[]): Array<{ id: string; quantity: number }> {
  return items.map((item) => ({ id: item.id, quantity: item.quantity }));
}

/** Binds expert deal workspace order editor and document issue actions. */
export function WireDealWorkspace(): void {
  const root = document.querySelector<HTMLElement>("[data-deal-page]");
  if (!root) {
    return;
  }

  const catalogUrl = root.getAttribute("data-catalog-url") || "/staff/catalog";
  const itemsAction = root.getAttribute("data-items-action") || "";
  const invoiceAction = root.getAttribute("data-invoice-action") || "";
  const editor = document.querySelector<HTMLElement>("[data-deal-editor]");
  const catalogBox = document.querySelector<HTMLElement>("[data-deal-catalog]");
  const cartBox = document.querySelector<HTMLElement>("[data-deal-cart]");
  const emptyBox = document.querySelector<HTMLElement>("[data-deal-empty]");
  const totalBox = document.querySelector<HTMLElement>("[data-deal-total]");
  const countBox = document.querySelector<HTMLElement>("[data-deal-catalog-count]");
  const searchInput = document.querySelector<HTMLInputElement>("[data-deal-search]");
  const moreButton = document.querySelector<HTMLButtonElement>("[data-deal-more]");
  const saveButton = document.querySelector<HTMLButtonElement>("[data-deal-save]");
  const noteField = document.querySelector<HTMLTextAreaElement>("[data-deal-note]");
  const expireField = document.querySelector<HTMLInputElement>("[data-deal-expire]");
  const errorBox = document.querySelector<HTMLElement>("[data-deal-error]");

  const items: CartItem[] = readInitialItems();
  let page = 1;
  let query = "";
  let done = false;
  let loading = false;
  let loadSeq = 0;
  let timer = 0;
  let request: AbortController | null = null;

  function setError(message: string): void {
    if (!errorBox) {
      return;
    }
    errorBox.textContent = message;
    errorBox.classList.toggle("hidden", !message);
  }

  function openEditor(): void {
    editor?.classList.remove("hidden");
    document.body.classList.add("overflow-hidden");
    if (!catalogBox?.childElementCount) {
      void loadCatalog(1, true);
    }
    render();
  }

  function closeEditor(): void {
    editor?.classList.add("hidden");
    document.body.classList.remove("overflow-hidden");
    setError("");
  }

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
      items[index] = { ...items[index], ...product, quantity: next };
    } else {
      items.push({ ...product, quantity: next });
    }
    render();
  }

  // Products picked from the header search land in this deal's item list.
  document.addEventListener(DEAL_ADD_PRODUCT, (event) => {
    const product = (event as CustomEvent<Omit<CartItem, "quantity">>).detail;
    if (product?.id) {
      openEditor();
      setQty(product, qtyOf(product.id) + 1);
    }
  });

  function render(): void {
    if (!cartBox || !emptyBox) {
      return;
    }
    cartBox.replaceChildren();
    if (!items.length) {
      emptyBox.classList.remove("hidden");
      totalBox?.classList.add("hidden");
    } else {
      emptyBox.classList.add("hidden");
      const total = items.reduce((sum, item) => sum + (Number(item.unitPrice) || 0) * item.quantity, 0);
      if (totalBox) {
        totalBox.textContent = `جمع: ${fa(total)} ریال`;
        totalBox.classList.remove("hidden");
      }
      for (const item of items) {
        const row = document.createElement("div");
        row.className = "flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2";
        const copy = document.createElement("div");
        copy.className = "min-w-0 flex-1";
        const title = document.createElement("p");
        title.className = "m-0 text-sm font-semibold";
        title.textContent = item.title;
        const meta = document.createElement("p");
        meta.className = "mt-1 mb-0 text-xs text-muted";
        meta.textContent = [item.code ? `کد ${item.code}` : "", item.unitPrice ? `${fa(item.unitPrice)} ریال` : "قیمت توافقی", item.unit]
          .filter(Boolean)
          .join(" · ");
        copy.append(title, meta);
        const actions = document.createElement("div");
        actions.className = "flex items-center gap-1";
        const minus = document.createElement("button");
        minus.type = "button";
        minus.className = "grid size-8 place-items-center rounded-full bg-paper text-brand";
        minus.textContent = "−";
        minus.addEventListener("click", () => setQty(item, item.quantity - 1));
        const label = document.createElement("span");
        label.className = "min-w-7 text-center text-sm font-bold";
        label.textContent = fa(item.quantity);
        const plus = document.createElement("button");
        plus.type = "button";
        plus.className = "grid size-8 place-items-center rounded-full bg-brand text-white";
        plus.textContent = "+";
        plus.addEventListener("click", () => setQty(item, item.quantity + 1));
        actions.append(minus, label, plus);
        row.append(copy, actions);
        cartBox.appendChild(row);
      }
    }
    if (saveButton) {
      saveButton.disabled = !items.length;
    }
    catalogBox?.querySelectorAll<HTMLElement>("[data-deal-product]").forEach((card) => {
      const id = card.getAttribute("data-product-id") || "";
      const quantity = qtyOf(id);
      const actions = card.querySelector<HTMLElement>("[data-deal-product-actions]");
      if (!actions) {
        return;
      }
      actions.replaceChildren();
      if (quantity > 0) {
        const wrap = document.createElement("div");
        wrap.className = "flex items-center gap-1";
        const minus = document.createElement("button");
        minus.type = "button";
        minus.className = "grid size-8 place-items-center rounded-full bg-white text-brand shadow-sm";
        minus.textContent = "−";
        minus.addEventListener("click", () => {
          const product = productFromCard(card);
          if (product) {
            setQty(product, quantity - 1);
          }
        });
        const label = document.createElement("span");
        label.className = "min-w-7 text-center text-xs font-bold";
        label.textContent = fa(quantity);
        const plus = document.createElement("button");
        plus.type = "button";
        plus.className = "grid size-8 place-items-center rounded-full bg-brand text-white";
        plus.textContent = "+";
        plus.addEventListener("click", () => {
          const product = productFromCard(card);
          if (product) {
            setQty(product, quantity + 1);
          }
        });
        wrap.append(minus, label, plus);
        actions.appendChild(wrap);
      } else {
        const add = document.createElement("button");
        add.type = "button";
        add.className = "inline-flex h-9 items-center rounded-full bg-brand px-3 text-xs font-semibold text-white";
        add.textContent = "افزودن";
        add.addEventListener("click", () => {
          const product = productFromCard(card);
          if (product) {
            setQty(product, 1);
          }
        });
        actions.appendChild(add);
      }
    });
  }

  function productFromCard(card: HTMLElement): CatalogProduct | null {
    const id = card.getAttribute("data-product-id") || "";
    if (!id) {
      return null;
    }
    return {
      id,
      title: card.getAttribute("data-product-title") || "محصول",
      code: card.getAttribute("data-product-code") || "",
      unit: card.getAttribute("data-product-unit") || "",
      unitPrice: Number(card.getAttribute("data-product-price") || 0) || 0,
    };
  }

  function paintCatalog(list: CatalogProduct[]): void {
    if (!catalogBox) {
      return;
    }
    catalogBox.replaceChildren();
    if (!list.length) {
      const empty = document.createElement("p");
      empty.className = "rounded-2xl bg-white px-4 py-8 text-center text-sm text-muted";
      empty.textContent = query ? "محصولی با این جستجو یافت نشد." : "محصولی در فهرست نیست.";
      catalogBox.appendChild(empty);
      return;
    }
    appendProducts(list);
  }

  function appendProducts(products: CatalogProduct[]): void {
    if (!catalogBox) {
      return;
    }
    catalogBox.querySelector("[data-deal-catalog-empty]")?.remove();
    for (const item of products) {
      if (catalogBox.querySelector(`[data-deal-product][data-product-id="${CSS.escape(item.id)}"]`)) {
        continue;
      }
      const card = document.createElement("article");
      card.className = "flex flex-wrap items-center gap-3 rounded-2xl bg-white px-3 py-2";
      card.dataset.dealProduct = "";
      card.dataset.productId = item.id;
      card.dataset.productTitle = item.title;
      card.dataset.productCode = item.code;
      card.dataset.productUnit = item.unit;
      card.dataset.productPrice = String(item.unitPrice || 0);
      const copy = document.createElement("div");
      copy.className = "min-w-0 flex-1";
      const title = document.createElement("p");
      title.className = "m-0 text-sm font-semibold";
      title.textContent = item.title;
      const meta = document.createElement("p");
      meta.className = "mt-1 mb-0 text-xs text-muted";
      meta.textContent = [item.code ? `کد ${item.code}` : "", item.unitPrice ? `${fa(item.unitPrice)} ریال` : "قیمت توافقی", item.unit]
        .filter(Boolean)
        .join(" · ");
      copy.append(title, meta);
      const actions = document.createElement("div");
      actions.dataset.dealProductActions = "";
      card.append(copy, actions);
      catalogBox.appendChild(card);
    }
    render();
  }

  async function loadCatalog(nextPage: number, replace: boolean): Promise<void> {
    if (loading) {
      return;
    }
    request?.abort();
    const seq = (loadSeq += 1);
    loading = true;
    const controller = new AbortController();
    request = controller;
    if (countBox && replace) {
      countBox.textContent = "در حال جستجو…";
    }
    if (moreButton) {
      moreButton.disabled = true;
      moreButton.textContent = "در حال بارگذاری…";
    }
    try {
      const params = new URLSearchParams();
      if (query) {
        params.set("q", query);
      }
      params.set("page", String(nextPage));
      const res = await fetch(`${catalogUrl}?${params.toString()}`, {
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
      if (!res.ok || payload.ok === false) {
        throw new Error(payload.message || "دریافت فهرست محصولات انجام نشد. لطفاً دوباره تلاش کنید.");
      }
      page = Number(payload.page) || nextPage;
      done = Boolean(payload.done);
      if (replace) {
        catalogBox?.replaceChildren();
      }
      const products = Array.isArray(payload.products) ? payload.products : [];
      if (!products.length && (replace || !catalogBox?.querySelector("[data-deal-product]"))) {
        paintCatalog([]);
      } else {
        appendProducts(products);
      }
      if (countBox) {
        const total = Number(payload.total) || 0;
        countBox.textContent = query
          ? `${fa(total)} محصول برای «${query}»`
          : `${fa(total)} محصول در فهرست`;
      }
      if (moreButton) {
        moreButton.classList.toggle("hidden", done);
        moreButton.disabled = false;
        moreButton.textContent = "محصولات بیشتر";
      }
    } catch (err) {
      if ((err as { name?: string }).name === "AbortError") {
        return;
      }
      if (countBox && replace) {
        countBox.textContent = "دریافت فهرست محصولات انجام نشد. لطفاً دوباره تلاش کنید.";
      }
      if (moreButton) {
        moreButton.disabled = false;
        moreButton.textContent = "تلاش مجدد";
      }
    } finally {
      if (seq === loadSeq) {
        loading = false;
      }
    }
  }

  async function postJson(url: string, body: Record<string, unknown>, busy?: HTMLButtonElement | null): Promise<void> {
    if (!url) {
      throw new Error("مسیر عملیات مشخص نیست.");
    }
    const idle = busy?.textContent || "";
    if (busy) {
      busy.disabled = true;
    }
    setError("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { ok?: boolean; message?: string; redirect?: string };
      if (!res.ok || !payload.ok) {
        throw new Error(payload.message || "عملیات انجام نشد.");
      }
      window.location.assign(payload.redirect || window.location.pathname);
    } catch (err) {
      setError(err instanceof Error ? err.message : "عملیات انجام نشد.");
      if (busy) {
        busy.disabled = false;
        busy.textContent = idle;
      }
    }
  }

  document.querySelectorAll<HTMLButtonElement>("[data-deal-edit]").forEach((button) => {
    button.addEventListener("click", openEditor);
  });
  document.querySelectorAll<HTMLButtonElement>("[data-deal-editor-close]").forEach((button) => {
    button.addEventListener("click", closeEditor);
  });

  searchInput?.addEventListener("input", () => {
    if (timer) {
      window.clearTimeout(timer);
    }
    timer = window.setTimeout(() => {
      query = (searchInput.value || "").trim();
      page = 1;
      done = false;
      void loadCatalog(1, true);
    }, 280);
  });

  moreButton?.addEventListener("click", () => {
    if (!done) {
      void loadCatalog(page + 1, false);
    }
  });

  saveButton?.addEventListener("click", () => {
    if (!items.length || !itemsAction) {
      return;
    }
    saveButton.textContent = "در حال ذخیره…";
    void postJson(itemsAction, { items: itemsPayload(items) }, saveButton);
  });

  document.querySelectorAll<HTMLButtonElement>("[data-deal-issue]").forEach((button) => {
    button.addEventListener("click", () => {
      const kind = button.getAttribute("data-deal-issue") || "proforma";
      const idle = button.textContent || "";
      button.disabled = true;
      button.textContent = "در حال صدور…";
      const body: Record<string, unknown> = {
        kind,
        note: noteField?.value || "",
        expireDays: Number(expireField?.value || 0) || 7,
      };
      if (items.length) {
        body.items = itemsPayload(items);
      }
      void postJson(invoiceAction, body, button).finally(() => {
        button.textContent = idle;
      });
    });
  });
}
