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
  const fileInput = document.querySelector<HTMLInputElement>("[data-purchase-files]");
  const filePick = document.querySelector("[data-purchase-files-pick]");
  const filePreview = document.querySelector<HTMLElement>("[data-purchase-file-preview]");
  const fileError = document.querySelector("[data-purchase-file-error]");
  const formError = document.querySelector("[data-purchase-form-error]");
  const noteField = document.querySelector<HTMLTextAreaElement>("#note");
  const captchaField = document.querySelector<HTMLInputElement>("#purchase-captcha");
  const captchaImage = document.querySelector<HTMLImageElement>("[data-captcha-image]");
  const captchaRefresh = document.querySelector<HTMLButtonElement>("[data-captcha-refresh]");
  const submits = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-purchase-submit]"));
  const historyList = document.querySelector<HTMLElement>("[data-purchase-history-list]");
  const historyEmpty = document.querySelector<HTMLElement>("[data-purchase-history-empty]");
  const historyStatus = document.querySelector<HTMLElement>("[data-purchase-history-status]");
  const historyRefresh = document.querySelector<HTMLButtonElement>("[data-purchase-history-refresh]");
  const historyPager = document.querySelector<HTMLElement>("[data-purchase-history-pager]");
  const historyPageLabel = document.querySelector<HTMLElement>("[data-purchase-history-page-label]");
  const historyPrev = document.querySelector<HTMLButtonElement>("[data-purchase-history-prev]");
  const historyNext = document.querySelector<HTMLButtonElement>("[data-purchase-history-next]");
  const historySection = document.querySelector<HTMLElement>("[data-purchase-history]");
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
  let historyTimer = 0;
  let historyPage = 1;
  let historyPageCount = 1;
  let historyTotal = 0;
  let submitting = false;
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

  function canSubmit(): boolean {
    const note = (noteField?.value || "").trim();
    return items.length > 0 || note.length > 0 || pendingFiles.length > 0;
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
    updateSubmitState();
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

  const MAX_FILES = 1;
  const MAX_BYTES = 5 * 1024 * 1024;
  const ALLOWED = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"]);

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

  function clearFiles(): void {
    pendingFiles.splice(0, pendingFiles.length);
    fileUrls.forEach((url) => URL.revokeObjectURL(url));
    fileUrls.clear();
  }

  function renderFiles(): void {
    if (!filePreview) {
      updateSubmitState();
      return;
    }

    filePreview.replaceChildren();
    const file = pendingFiles[0];
    filePreview.classList.toggle("hidden", !file);

    if (!file) {
      updateSubmitState();
      return;
    }

    const mime = fileMime(file);
    const card = document.createElement("div");
    card.className = "p-3";

    if (file.type.startsWith("image/") || mime.startsWith("image/")) {
      const img = document.createElement("img");
      let url = fileUrls.get(file);
      if (!url) {
        url = URL.createObjectURL(file);
        fileUrls.set(file, url);
      }
      img.src = url;
      img.alt = file.name;
      img.className = "mx-auto max-h-56 w-full rounded-xl object-contain";
      card.appendChild(img);
    } else if (file.type === "application/pdf" || mime === "application/pdf") {
      let url = fileUrls.get(file);
      if (!url) {
        url = URL.createObjectURL(file);
        fileUrls.set(file, url);
      }
      const embed = document.createElement("iframe");
      embed.src = url;
      embed.title = file.name;
      embed.className = "h-56 w-full rounded-xl border-0 bg-white";
      card.appendChild(embed);
    }

    const meta = document.createElement("div");
    meta.className = "mt-3 flex items-center justify-between gap-3";
    const name = document.createElement("span");
    name.className = "min-w-0 truncate text-xs font-medium";
    name.textContent = file.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "shrink-0 text-xs font-semibold text-red-600 hover:text-red-700";
    remove.textContent = "حذف";
    remove.addEventListener("click", () => {
      clearFiles();
      renderFiles();
      if (fileInput) {
        fileInput.value = "";
      }
    });
    meta.append(name, remove);
    card.append(meta);
    filePreview.append(card);
    updateSubmitState();
  }

  function fileMime(file: File): string {
    const mime = file.type.toLowerCase();
    if (mime) {
      return mime;
    }
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (ext === "jpg" || ext === "jpeg") {
      return "image/jpeg";
    }
    if (ext === "png") {
      return "image/png";
    }
    if (ext === "webp") {
      return "image/webp";
    }
    if (ext === "pdf") {
      return "application/pdf";
    }
    return "";
  }

  function addFiles(list: FileList | File[]): void {
    setFileError("");
    const incoming = Array.from(list);
    if (!incoming.length) {
      return;
    }

    const file = incoming[0];
    const mime = fileMime(file);
    if (!ALLOWED.has(mime)) {
      setFileError("فقط یک تصویر (JPEG، JPG، PNG، WEBP) یا PDF مجاز است.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setFileError("حجم فایل حداکثر ۵ مگابایت است.");
      return;
    }
    if (incoming.length > MAX_FILES) {
      setFileError("فقط یک فایل می‌توانید پیوست کنید.");
    }

    clearFiles();
    pendingFiles.push(file);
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

  noteField?.addEventListener("input", () => {
    updateSubmitState();
  });

  function formatHistoryTime(value: string): string {
    if (!value) {
      return "";
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("fa-IR");
  }

  function setHistoryStatus(message: string): void {
    if (historyStatus) {
      historyStatus.textContent = message;
    }
  }

  function buildHistoryItem(item: PurchaseHistoryItem): HTMLElement {
    const link = document.createElement("a");
    link.className =
      "block rounded-3xl border border-transparent bg-paper px-4 py-4 text-inherit no-underline hover:border-brand/20 hover:bg-brand-soft";
    link.href = item.detailPath;

    const top = document.createElement("div");
    top.className = "flex flex-wrap items-start justify-between gap-3";

    const body = document.createElement("div");
    const title = document.createElement("p");
    title.className = "m-0 font-semibold";
    title.textContent = item.title;

    const meta = document.createElement("p");
    meta.className = "mt-1 mb-0 text-xs text-muted";
    const rating = Number(item.customerRating) || 0;
    const ratingLabel = rating >= 1 && rating <= 5 ? ` · ${"★".repeat(rating)}${"☆".repeat(5 - rating)}` : "";
    meta.textContent = `${formatHistoryTime(item.createdAt)}${item.didarDealId ? " · دیدار" : ""}${ratingLabel}`;

    body.append(title, meta);

    const badge = document.createElement("span");
    badge.className = `inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold ${item.statusClass}`;
    badge.textContent = item.statusLabel;

    top.append(body, badge);

    const listEl = document.createElement("ul");
    listEl.className = "mt-3 mb-0 list-none space-y-1 p-0 text-sm";
    item.items.forEach((line) => {
      const row = document.createElement("li");
      row.className = "text-ink/80";
      row.textContent = `${line.title} × ${fa(line.quantity)}${line.unit ? ` ${line.unit}` : ""}`;
      listEl.append(row);
    });
    if (item.items.length) {
      link.append(top, listEl);
    } else {
      link.append(top);
    }

    if (item.note) {
      const note = document.createElement("p");
      note.className = "mt-3 mb-0 text-sm text-muted";
      note.textContent = item.note;
      link.append(note);
    }

    if (item.attachmentCount > 0) {
      const files = document.createElement("p");
      files.className = "mt-3 mb-0 text-xs font-semibold text-brand";
      files.textContent = `${fa(item.attachmentCount)} پیوست — مشاهده در جزئیات`;
      link.append(files);
    }

    return link;
  }

  function renderHistoryPager(page: number, pageCount: number, total: number): void {
    historyPage = page;
    historyPageCount = pageCount;
    historyTotal = total;

    if (historyPageLabel) {
      const totalLabel = total ? ` · ${fa(total)} درخواست` : "";
      historyPageLabel.textContent = `صفحه ${fa(page)} از ${fa(pageCount)}${totalLabel}`;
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
    if (!historyList) {
      return;
    }
    historyList.replaceChildren();
    rows.forEach((item) => {
      historyList.append(buildHistoryItem(item));
    });
    historyEmpty?.classList.toggle("hidden", rows.length > 0);
    renderHistoryPager(page, pageCount, total);
  }

  async function loadHistory(manual = false, page = historyPage): Promise<void> {
    if (!historyList) {
      return;
    }

    const idleLabel = historyRefresh?.textContent || "بروزرسانی سوابق";
    if (manual && historyRefresh) {
      historyRefresh.disabled = true;
      historyRefresh.textContent = "در حال بروزرسانی...";
    }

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
        syncedAt?: string;
      };
      if (!res.ok || !payload.ok || !Array.isArray(payload.requests)) {
        throw new Error(payload.message || "دریافت سوابق انجام نشد.");
      }
      renderHistory(
        payload.requests,
        Number(payload.page) || page,
        Number(payload.pageCount) || 1,
        Number(payload.total) || payload.requests.length
      );
      const syncedAt = payload.syncedAt ? new Date(payload.syncedAt) : new Date();
      setHistoryStatus(`آخرین بروزرسانی: ${syncedAt.toLocaleTimeString("fa-IR")}`);
    } catch (err) {
      if (manual) {
        setHistoryStatus(err instanceof Error ? err.message : "دریافت سوابق انجام نشد.");
      }
    } finally {
      if (manual && historyRefresh) {
        historyRefresh.disabled = false;
        historyRefresh.textContent = idleLabel;
      }
    }
  }

  if (historyList) {
    historyPage = Math.max(1, Number(historySection?.getAttribute("data-history-page") || 1) || 1);
    historyPageCount = Math.max(1, Number(historySection?.getAttribute("data-history-page-count") || 1) || 1);
    historyTotal = Math.max(0, Number(historySection?.getAttribute("data-history-total") || 0) || 0);
    renderHistoryPager(historyPage, historyPageCount, historyTotal);

    historyRefresh?.addEventListener("click", () => {
      void loadHistory(true, historyPage);
    });
    historyPrev?.addEventListener("click", () => {
      if (historyPage > 1) {
        void loadHistory(true, historyPage - 1);
      }
    });
    historyNext?.addEventListener("click", () => {
      if (historyPage < historyPageCount) {
        void loadHistory(true, historyPage + 1);
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        void loadHistory(false, historyPage);
      }
    });
    historyTimer = window.setInterval(() => {
      void loadHistory(false, historyPage);
    }, 30_000);
    window.addEventListener("beforeunload", () => {
      if (historyTimer) {
        window.clearInterval(historyTimer);
      }
    });
    setHistoryStatus("سوابق به‌صورت زنده از دیدار خوانده می‌شود.");
  }

  formEl.addEventListener("submit", (event) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    if (!canSubmit()) {
      setFormError("حداقل یک محصول، توضیح یا پیوست وارد کنید.");
      return;
    }

    submitting = true;
    const idleLabels = submits.map((button) => button.textContent || "ارسال درخواست خرید");
    submits.forEach((button) => {
      button.disabled = true;
      button.textContent = "در حال ارسال...";
    });
    setFormError("");

    const body = new FormData();
    body.set("items", itemsField.value);
    body.set("note", noteField?.value || "");
    body.set("captcha", captchaField?.value || "");
    pendingFiles.forEach((file) => body.append("files", file, file.name));

    void (async () => {
      let redirected = false;
      try {
        const res = await fetch("/purchase-requests", {
          method: "POST",
          headers: { Accept: "application/json" },
          body,
        });
        const payload = (await res.json()) as {
          ok?: boolean;
          message?: string;
          redirect?: string;
          requests?: PurchaseHistoryItem[];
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
          throw new Error(payload.message || "ثبت درخواست خرید انجام نشد.");
        }

        window.localStorage.removeItem(storageKey(customerId));
        redirected = true;
        window.location.assign(payload.redirect || "/purchase-requests");
      } catch (err) {
        setFormError(err instanceof Error ? err.message : "ثبت درخواست خرید انجام نشد.");
      } finally {
        if (!redirected) {
          submitting = false;
          submits.forEach((button, index) => {
            button.textContent = idleLabels[index];
          });
          updateSubmitState();
        }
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
    submitBtn.textContent = "در حال ثبت...";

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
        setStatus(payload.message || "امتیاز شما ثبت شد.", "success");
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
