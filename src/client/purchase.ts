type CatalogProduct = {
  id: string;
  title: string;
  code: string;
  unit: string;
  unitPrice: number;
  stock: string;
};

type CartItem = {
  id: string;
  title: string;
  quantity: number;
  unitPrice: number;
  unit: string;
  code: string;
};

function storageKey(customerId: string): string {
  return `damoon.purchase.cart:${customerId || "guest"}`;
}

function fa(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString("fa-IR");
}

function readCart(customerId: string): CartItem[] {
  try {
    const raw = window.localStorage.getItem(storageKey(customerId));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((row) => {
        const record = row && typeof row === "object" ? (row as Record<string, unknown>) : {};
        const id = String(record.id || "").trim();
        const title = String(record.title || "محصول").trim() || "محصول";
        const quantity = Math.min(9999, Math.max(1, Math.floor(Number(record.quantity) || 0)));
        if (!id || !quantity) {
          return null;
        }
        return {
          id,
          title,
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

function writeCart(customerId: string, items: CartItem[]): void {
  window.localStorage.setItem(storageKey(customerId), JSON.stringify(items));
}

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
  const parts: string[] = [];
  if (item.code) {
    parts.push(`کد ${item.code}`);
  }
  parts.push(item.unitPrice ? `${fa(item.unitPrice)} تومان` : "قیمت توافقی");
  if (item.unit) {
    parts.push(item.unit);
  }
  if (item.stock) {
    parts.push(`موجودی ${item.stock}`);
  }
  return parts.join(" · ");
}

export function wirePurchaseForm(): void {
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
  const fileInput = document.querySelector<HTMLInputElement>("[data-purchase-files]");
  const filePick = document.querySelector("[data-purchase-files-pick]");
  const fileList = document.querySelector("[data-purchase-file-list]");
  const fileError = document.querySelector("[data-purchase-file-error]");
  const formError = document.querySelector("[data-purchase-form-error]");
  const noteField = document.querySelector<HTMLTextAreaElement>("#note");
  const submits = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-purchase-submit]"));
  if (!form || !hidden || !cart || !list) {
    return;
  }

  const formEl = form;
  const itemsField = hidden;
  const cartBox = cart;
  const listBox = list;
  const customerId = pageRoot?.getAttribute("data-customer-id") || "";
  const shouldReset = Boolean(pageRoot?.hasAttribute("data-purchase-reset"));
  const items: CartItem[] = shouldReset ? [] : readCart(customerId);
  if (shouldReset) {
    window.localStorage.removeItem(storageKey(customerId));
  }

  let page = 1;
  let query = "";
  let done = more?.classList.contains("hidden") ?? true;
  let loading = false;
  let loadSeq = 0;
  let timer = 0;
  let request: AbortController | null = null;
  const pendingFiles: File[] = [];
  const fileUrls = new Map<File, string>();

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
    minus.setAttribute("aria-label", "کم کردن");
    minus.textContent = "−";
    minus.addEventListener("click", () => setQty(product, quantity - 1));
    const label = document.createElement("span");
    label.className = "min-w-8 text-center text-sm font-bold";
    label.textContent = fa(quantity);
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
    listBox.querySelectorAll<HTMLElement>("[data-product-card]").forEach((card) => paintCard(card));
  }

  function renderCart(): void {
    itemsField.value = JSON.stringify(items.map((item) => ({ id: item.id, quantity: item.quantity })));
    writeCart(customerId, items);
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
      lineTotal.textContent = item.unitPrice ? `${fa(item.unitPrice * item.quantity)} تومان` : "قیمت توافقی";
      bottom.append(stepper(item, item.quantity), lineTotal);
      row.append(top, bottom);
      cartBox.appendChild(row);
    });

    const countValue = items.reduce((sum, item) => sum + item.quantity, 0);
    const money = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    empty?.classList.toggle("hidden", items.length > 0);
    if (badge) {
      badge.textContent = fa(countValue);
    }
    if (totalBox) {
      totalBox.classList.toggle("hidden", items.length === 0);
      totalBox.textContent = money > 0 ? `جمع تقریبی: ${fa(money)} تومان` : items.length ? "قیمت این سفارش توافقی است." : "";
    }
    if (dock) {
      dock.classList.toggle("hidden", items.length === 0);
    }
    if (dockLabel) {
      dockLabel.textContent = items.length ? `${fa(items.length)} قلم · ${fa(countValue)} عدد` : "خالی";
    }
    submits.forEach((button) => {
      if (button.hasAttribute("form") && !button.getAttribute("form")) {
        button.setAttribute("form", formEl.id || "purchase-form");
      }
      button.disabled = items.length === 0;
    });
  }

  function render(): void {
    renderCart();
    paintList();
  }

  function emptyCatalog(message: string, hint: string): void {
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
      count.textContent = "در حال جستجو...";
      return;
    }
    if (!total) {
      count.textContent = query ? "محصولی با این جستجو پیدا نشد." : "اگر فهرست خالی است، ابتدا باید محصولات در بخش توسعه‌دهنده سینک شوند.";
      return;
    }
    count.textContent = query
      ? `${fa(total)} محصول برای «${query}» پیدا شد.`
      : `${fa(total)} محصول در فهرست است. نام یا کد را بنویسید.`;
  }

  async function loadPage(nextPage: number, replace: boolean): Promise<void> {
    if (loading && !replace) {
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
      more.textContent = "در حال بارگذاری...";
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
        throw new Error(payload.message || "فهرست محصولات دریافت نشد.");
      }
      page = Number(payload.page) || nextPage;
      done = Boolean(payload.done);
      const products = payload.products || [];
      if (replace) {
        listBox.replaceChildren();
      }
      if (!products.length && (replace || !listBox.querySelector("[data-product-card]"))) {
        emptyCatalog(
          query ? "محصولی با این جستجو پیدا نشد" : "محصولی پیدا نشد",
          query ? "عبارت دیگری امتحان کنید یا کد محصول را بنویسید." : "اگر فهرست خالی است، ابتدا باید محصولات در بخش توسعه‌دهنده سینک شوند."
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
        emptyCatalog("فهرست محصولات دریافت نشد", err instanceof Error ? err.message : "بعداً دوباره تلاش کنید.");
      }
      if (more) {
        more.disabled = false;
        more.textContent = "تلاش دوباره";
      }
    } finally {
      if (seq === loadSeq) {
        loading = false;
      }
    }
  }

  listBox.addEventListener("click", (event) => {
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

  const MAX_FILES = 5;
  const MAX_BYTES = 5 * 1024 * 1024;
    const ALLOWED = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "application/pdf"]);

  function setFileError(message: string): void {
    if (!fileError) {
      return;
    }
    fileError.textContent = message;
    fileError.classList.toggle("hidden", !message);
  }

  function setFormError(message: string): void {
    if (!formError) {
      return;
    }
    formError.textContent = message;
    formError.classList.toggle("hidden", !message);
  }

  function renderFiles(): void {
    if (!fileList) {
      return;
    }
    fileList.replaceChildren();
    pendingFiles.forEach((file, index) => {
      const chip = document.createElement("div");
      chip.className = "flex items-center gap-2 rounded-2xl bg-paper px-2 py-2";
      if (file.type.startsWith("image/")) {
        const img = document.createElement("img");
        let url = fileUrls.get(file);
        if (!url) {
          url = URL.createObjectURL(file);
          fileUrls.set(file, url);
        }
        img.src = url;
        img.alt = "";
        img.className = "h-10 w-10 rounded-xl object-cover";
        chip.appendChild(img);
      }
      const name = document.createElement("span");
      name.className = "max-w-36 truncate text-xs font-medium";
      name.textContent = file.name;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-xs font-semibold text-red-600";
      remove.textContent = "حذف";
      remove.addEventListener("click", () => {
        const url = fileUrls.get(file);
        if (url) {
          URL.revokeObjectURL(url);
          fileUrls.delete(file);
        }
        pendingFiles.splice(index, 1);
        renderFiles();
      });
      chip.append(name, remove);
      fileList.appendChild(chip);
    });
  }

  function addFiles(list: FileList | File[]): void {
    setFileError("");
    for (const file of Array.from(list)) {
      if (pendingFiles.length >= MAX_FILES) {
        setFileError(`حداکثر ${MAX_FILES.toLocaleString("fa-IR")} فایل می‌توانید پیوست کنید.`);
        break;
      }
      if (!ALLOWED.has(file.type)) {
        setFileError("فقط تصویر یا PDF مجاز است.");
        continue;
      }
      if (file.size > MAX_BYTES) {
        setFileError("حجم هر فایل حداکثر ۵ مگابایت است.");
        continue;
      }
      pendingFiles.push(file);
    }
    renderFiles();
    if (fileInput) {
      fileInput.value = "";
    }
  }

  filePick?.addEventListener("click", () => fileInput?.click());
  fileInput?.addEventListener("change", () => {
    if (fileInput.files?.length) {
      addFiles(fileInput.files);
    }
  });

  formEl.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!items.length) {
      return;
    }

    const idleLabels = submits.map((button) => button.textContent || "ارسال درخواست خرید");
    submits.forEach((button) => {
      button.disabled = true;
      button.textContent = "در حال ارسال...";
    });
    setFormError("");

    const body = new FormData();
    body.set("items", itemsField.value);
    body.set("note", noteField?.value || "");
    pendingFiles.forEach((file) => body.append("files", file, file.name));

    void (async () => {
      try {
        const res = await fetch("/purchase-requests", {
          method: "POST",
          headers: { Accept: "application/json" },
          body,
        });
        const payload = (await res.json()) as { ok?: boolean; message?: string; redirect?: string };
        if (!res.ok || !payload.ok) {
          throw new Error(payload.message || "ثبت درخواست خرید انجام نشد.");
        }
        window.localStorage.removeItem(storageKey(customerId));
        window.location.assign(payload.redirect || "/purchase-requests");
      } catch (err) {
        setFormError(err instanceof Error ? err.message : "ثبت درخواست خرید انجام نشد.");
        submits.forEach((button, index) => {
          button.disabled = false;
          button.textContent = idleLabels[index];
        });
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

  render();
}
