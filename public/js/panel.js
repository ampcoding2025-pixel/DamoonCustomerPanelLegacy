"use strict";
(() => {
  // src/client/cart.ts
  var CART_CHANGED = "damoon-cart-changed";
  function CartStorageKey(customerId) {
    return `damoon.purchase.cart:${customerId || "guest"}`;
  }
  function FaNumber(value) {
    return Math.max(0, Math.round(value)).toLocaleString("fa-IR");
  }
  var FA_DIGITS = "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9";
  var AR_DIGITS = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";
  function ParseToman(label) {
    let normalized = "";
    for (const char of label) {
      const fa2 = FA_DIGITS.indexOf(char);
      const ar = AR_DIGITS.indexOf(char);
      normalized += fa2 >= 0 ? String(fa2) : ar >= 0 ? String(ar) : char;
    }
    return Number(normalized.replace(/[^\d]/g, "")) || 0;
  }
  function CartMetaLine(item) {
    const parts = [];
    if (item.code) {
      parts.push(`\u06A9\u062F ${item.code}`);
    }
    parts.push(item.unitPrice ? `${FaNumber(item.unitPrice)} \u062A\u0648\u0645\u0627\u0646` : "\u0642\u06CC\u0645\u062A \u062A\u0648\u0627\u0641\u0642\u06CC");
    if (item.unit) {
      parts.push(item.unit);
    }
    if (item.stock) {
      parts.push(`\u0645\u0648\u062C\u0648\u062F\u06CC ${item.stock}`);
    }
    return parts.join(" \xB7 ");
  }
  function ReadCart(customerId) {
    try {
      const raw = window.localStorage.getItem(CartStorageKey(customerId));
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.map((row) => {
        const record = row && typeof row === "object" ? row : {};
        const id = String(record.id || "").trim();
        const title = String(record.title || "\u0645\u062D\u0635\u0648\u0644").trim() || "\u0645\u062D\u0635\u0648\u0644";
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
          code: String(record.code || "")
        };
      }).filter((item) => Boolean(item));
    } catch {
      return [];
    }
  }
  function WriteCart(customerId, items) {
    const key = CartStorageKey(customerId);
    const next = JSON.stringify(items);
    if (window.localStorage.getItem(key) === next) {
      return;
    }
    window.localStorage.setItem(key, next);
    window.dispatchEvent(new Event(CART_CHANGED));
  }
  function ClearCart(customerId) {
    const key = CartStorageKey(customerId);
    if (!window.localStorage.getItem(key)) {
      return;
    }
    window.localStorage.removeItem(key);
    window.dispatchEvent(new Event(CART_CHANGED));
  }
  function SetCartQty(customerId, product, quantity) {
    const items = ReadCart(customerId);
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
        code: product.code
      });
    }
    WriteCart(customerId, items);
  }
  function stepper(customerId, item) {
    const wrap = document.createElement("div");
    wrap.className = "flex items-center gap-1";
    const minus = document.createElement("button");
    minus.type = "button";
    minus.className = "grid size-8 place-items-center rounded-full bg-brand-soft text-base font-bold text-brand hover:bg-line";
    minus.setAttribute("aria-label", "\u06A9\u0645 \u06A9\u0631\u062F\u0646");
    minus.textContent = "\u2212";
    minus.addEventListener("click", (event) => {
      event.stopPropagation();
      SetCartQty(customerId, item, item.quantity - 1);
    });
    const label = document.createElement("span");
    label.className = "min-w-7 text-center text-sm font-bold text-brand";
    label.textContent = FaNumber(item.quantity);
    const plus = document.createElement("button");
    plus.type = "button";
    plus.className = "grid size-8 place-items-center rounded-full bg-brand text-base font-bold text-white hover:bg-brand-dark";
    plus.setAttribute("aria-label", "\u0627\u0641\u0632\u0648\u062F\u0646");
    plus.textContent = "+";
    plus.addEventListener("click", (event) => {
      event.stopPropagation();
      SetCartQty(customerId, item, item.quantity + 1);
    });
    wrap.append(minus, label, plus);
    return wrap;
  }
  function CartAddControl(customerId, product) {
    const current = ReadCart(customerId).find((item) => item.id === product.id);
    if (!current) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark";
      button.textContent = "\u0627\u0641\u0632\u0648\u062F\u0646 \u0628\u0647 \u0633\u0628\u062F \u062E\u0631\u06CC\u062F";
      button.addEventListener("click", () => {
        SetCartQty(customerId, product, 1);
      });
      return button;
    }
    const wrap = document.createElement("div");
    wrap.className = "mt-4 flex items-center justify-between gap-3";
    const note = document.createElement("span");
    note.className = "text-xs font-semibold text-brand";
    note.textContent = "\u062F\u0631 \u0633\u0628\u062F";
    wrap.append(note, stepper(customerId, current));
    return wrap;
  }
  function WirePanelCart() {
    const root = document.querySelector("[data-panel-cart]");
    const toggle = document.querySelector("[data-panel-cart-toggle]");
    const panel = document.querySelector("[data-panel-cart-panel]");
    const list = document.querySelector("[data-panel-cart-list]");
    const empty = document.querySelector("[data-panel-cart-empty]");
    const badge = document.querySelector("[data-panel-cart-badge]");
    const total = document.querySelector("[data-panel-cart-total]");
    const checkoutWrap = document.querySelector("[data-panel-cart-checkout-wrap]");
    if (!root || !toggle || !panel || !list) {
      return;
    }
    const customerId = root.getAttribute("data-customer-id") || "";
    function isOpen() {
      return !panel.classList.contains("hidden");
    }
    function setOpen(open) {
      panel.classList.toggle("hidden", !open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    }
    function render() {
      const items = ReadCart(customerId);
      const count = items.reduce((sum, item) => sum + item.quantity, 0);
      const money = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
      if (badge) {
        badge.textContent = FaNumber(count);
        badge.classList.toggle("hidden", count < 1);
      }
      list.replaceChildren();
      items.forEach((item) => {
        const row = document.createElement("div");
        row.className = "rounded-2xl bg-brand-soft px-3 py-3";
        const top = document.createElement("div");
        top.className = "flex items-start justify-between gap-3";
        const copy = document.createElement("div");
        copy.className = "min-w-0";
        const title = document.createElement("p");
        title.className = "m-0 text-sm font-semibold text-brand";
        title.textContent = item.title;
        const meta = document.createElement("p");
        meta.className = "mt-1 mb-0 text-xs text-brand/65";
        meta.textContent = CartMetaLine(item);
        copy.append(title, meta);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "text-xs font-semibold text-red-600 hover:text-red-700";
        remove.textContent = "\u062D\u0630\u0641";
        remove.addEventListener("click", (event) => {
          event.stopPropagation();
          SetCartQty(customerId, item, 0);
        });
        top.append(copy, remove);
        const bottom = document.createElement("div");
        bottom.className = "mt-3 flex items-center justify-between gap-3";
        const lineTotal = document.createElement("span");
        lineTotal.className = "text-xs font-semibold text-brand";
        lineTotal.textContent = item.unitPrice ? `${FaNumber(item.unitPrice * item.quantity)} \u062A\u0648\u0645\u0627\u0646` : "\u0642\u06CC\u0645\u062A \u062A\u0648\u0627\u0641\u0642\u06CC";
        bottom.append(stepper(customerId, item), lineTotal);
        row.append(top, bottom);
        list.appendChild(row);
      });
      empty?.classList.toggle("hidden", items.length > 0);
      checkoutWrap?.classList.toggle("hidden", items.length === 0);
      if (total) {
        total.classList.toggle("hidden", items.length === 0);
        total.textContent = money > 0 ? `\u062C\u0645\u0639 \u062A\u0642\u0631\u06CC\u0628\u06CC: ${FaNumber(money)} \u062A\u0648\u0645\u0627\u0646` : items.length ? "\u0642\u06CC\u0645\u062A \u0627\u06CC\u0646 \u0633\u0641\u0627\u0631\u0634 \u062A\u0648\u0627\u0641\u0642\u06CC \u0627\u0633\u062A." : "";
      }
    }
    toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      setOpen(!isOpen());
    });
    document.addEventListener("click", (event) => {
      if (!root.contains(event.target)) {
        setOpen(false);
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    });
    window.addEventListener(CART_CHANGED, render);
    window.addEventListener("storage", (event) => {
      if (event.key === CartStorageKey(customerId)) {
        render();
      }
    });
    render();
  }

  // src/client/purchase.ts
  function productFromCard(card) {
    const id = card.getAttribute("data-product-id") || "";
    const title = card.getAttribute("data-product-title") || "\u0645\u062D\u0635\u0648\u0644";
    if (!id) {
      return null;
    }
    return {
      id,
      title,
      code: card.getAttribute("data-product-code") || "",
      unit: card.getAttribute("data-product-unit") || "",
      unitPrice: Number(card.getAttribute("data-product-price") || 0) || 0,
      stock: ""
    };
  }
  function metaLine(item) {
    return CartMetaLine(item);
  }
  function WirePurchaseForm() {
    const pageRoot = document.querySelector("[data-purchase-page]");
    const form = document.querySelector("[data-purchase-form]");
    const hidden = document.querySelector("[data-purchase-items]");
    const cart = document.querySelector("[data-purchase-cart]");
    const empty = document.querySelector("[data-purchase-empty]");
    const list = document.querySelector("[data-purchase-list]");
    const search = document.querySelector("[data-purchase-search]");
    const more = document.querySelector("[data-purchase-more]");
    const count = document.querySelector("[data-purchase-count]");
    const badge = document.querySelector("[data-purchase-badge]");
    const totalBox = document.querySelector("[data-purchase-total]");
    const dock = document.querySelector("[data-purchase-dock]");
    const dockLabel = document.querySelector("[data-purchase-dock-label]");
    const dockOpen = document.querySelector("[data-purchase-dock-open]");
    const fileInput = document.querySelector("[data-purchase-files]");
    const filePick = document.querySelector("[data-purchase-files-pick]");
    const filePreview = document.querySelector("[data-purchase-file-preview]");
    const fileError = document.querySelector("[data-purchase-file-error]");
    const formError = document.querySelector("[data-purchase-form-error]");
    const noteField = document.querySelector("#note");
    const captchaField = document.querySelector("#purchase-captcha");
    const captchaImage = document.querySelector("[data-captcha-image]");
    const captchaRefresh = document.querySelector("[data-captcha-refresh]");
    const submits = Array.from(document.querySelectorAll("[data-purchase-submit]"));
    if (!form || !hidden || !cart) {
      return;
    }
    const formEl = form;
    const itemsField = hidden;
    const cartBox = cart;
    const listBox = list;
    const customerId = pageRoot?.getAttribute("data-customer-id") || "";
    const shouldReset = Boolean(pageRoot?.hasAttribute("data-purchase-reset"));
    const items = shouldReset ? [] : ReadCart(customerId);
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
    let request = null;
    const pendingFiles = [];
    const fileUrls = /* @__PURE__ */ new Map();
    function qtyOf(id) {
      return items.find((item) => item.id === id)?.quantity || 0;
    }
    function setQty(product, quantity) {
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
          code: product.code
        });
      }
      render();
    }
    function stepper2(product, quantity) {
      const wrap = document.createElement("div");
      wrap.className = "flex items-center gap-1";
      const minus = document.createElement("button");
      minus.type = "button";
      minus.className = "grid size-9 place-items-center rounded-full bg-white text-lg font-bold text-brand shadow-sm hover:bg-brand-soft";
      minus.setAttribute("aria-label", "\u06A9\u0645 \u06A9\u0631\u062F\u0646");
      minus.textContent = "\u2212";
      minus.addEventListener("click", () => setQty(product, quantity - 1));
      const label = document.createElement("span");
      label.className = "min-w-8 text-center text-sm font-bold";
      label.textContent = FaNumber(quantity);
      const plus = document.createElement("button");
      plus.type = "button";
      plus.className = "grid size-9 place-items-center rounded-full bg-brand text-lg font-bold text-white hover:bg-brand-dark";
      plus.setAttribute("aria-label", "\u0627\u0641\u0632\u0648\u062F\u0646");
      plus.textContent = "+";
      plus.addEventListener("click", () => setQty(product, quantity + 1));
      wrap.append(minus, label, plus);
      return wrap;
    }
    function addButton(product) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "inline-flex h-10 items-center rounded-full bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark";
      button.textContent = "\u0627\u0641\u0632\u0648\u062F\u0646";
      button.addEventListener("click", () => setQty(product, 1));
      return button;
    }
    function paintCard(card) {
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
      actions.replaceChildren(quantity > 0 ? stepper2(product, quantity) : addButton(product));
    }
    function paintList() {
      listBox?.querySelectorAll("[data-product-card]").forEach((card) => paintCard(card));
    }
    function canSubmit() {
      const note = (noteField?.value || "").trim();
      return items.length > 0 || note.length > 0 || pendingFiles.length > 0;
    }
    function updateSubmitState() {
      const allowed = canSubmit();
      submits.forEach((button) => {
        if (button.hasAttribute("form") && !button.getAttribute("form")) {
          button.setAttribute("form", formEl.id || "purchase-form");
        }
        button.disabled = !allowed;
      });
    }
    function renderCart() {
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
        remove.textContent = "\u062D\u0630\u0641";
        remove.addEventListener("click", () => setQty(item, 0));
        top.append(copy, remove);
        const bottom = document.createElement("div");
        bottom.className = "mt-3 flex items-center justify-between gap-3";
        const lineTotal = document.createElement("span");
        lineTotal.className = "text-xs font-semibold text-brand";
        lineTotal.textContent = item.unitPrice ? `${FaNumber(item.unitPrice * item.quantity)} \u062A\u0648\u0645\u0627\u0646` : "\u0642\u06CC\u0645\u062A \u062A\u0648\u0627\u0641\u0642\u06CC";
        bottom.append(stepper2(item, item.quantity), lineTotal);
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
        totalBox.textContent = money > 0 ? `\u062C\u0645\u0639 \u062A\u0642\u0631\u06CC\u0628\u06CC: ${FaNumber(money)} \u062A\u0648\u0645\u0627\u0646` : items.length ? "\u0642\u06CC\u0645\u062A \u0627\u06CC\u0646 \u0633\u0641\u0627\u0631\u0634 \u062A\u0648\u0627\u0641\u0642\u06CC \u0627\u0633\u062A." : "";
      }
      if (dock) {
        dock.classList.toggle("hidden", items.length === 0);
      }
      if (dockLabel) {
        dockLabel.textContent = items.length ? `${FaNumber(items.length)} \u0642\u0644\u0645 \xB7 ${FaNumber(countValue)} \u0639\u062F\u062F` : "\u062E\u0627\u0644\u06CC";
      }
      updateSubmitState();
    }
    function render() {
      renderCart();
      paintList();
    }
    function emptyCatalog(message, hint) {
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
    function appendProducts(products) {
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
    function setCount(total, searching) {
      if (!count) {
        return;
      }
      if (searching) {
        count.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u062C\u0633\u062A\u062C\u0648...";
        return;
      }
      if (!total) {
        count.textContent = query ? "\u0645\u062D\u0635\u0648\u0644\u06CC \u0628\u0627 \u0627\u06CC\u0646 \u062C\u0633\u062A\u062C\u0648 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F." : "\u0627\u06AF\u0631 \u0641\u0647\u0631\u0633\u062A \u062E\u0627\u0644\u06CC \u0627\u0633\u062A\u060C \u0627\u0628\u062A\u062F\u0627 \u0628\u0627\u06CC\u062F \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u062F\u0631 \u0628\u062E\u0634 \u062A\u0648\u0633\u0639\u0647\u200C\u062F\u0647\u0646\u062F\u0647 \u0633\u06CC\u0646\u06A9 \u0634\u0648\u0646\u062F.";
        return;
      }
      count.textContent = query ? `${FaNumber(total)} \u0645\u062D\u0635\u0648\u0644 \u0628\u0631\u0627\u06CC \xAB${query}\xBB \u067E\u06CC\u062F\u0627 \u0634\u062F.` : `${FaNumber(total)} \u0645\u062D\u0635\u0648\u0644 \u062F\u0631 \u0641\u0647\u0631\u0633\u062A \u0627\u0633\u062A. \u0646\u0627\u0645 \u06CC\u0627 \u06A9\u062F \u0631\u0627 \u0628\u0646\u0648\u06CC\u0633\u06CC\u062F.`;
    }
    async function loadPage(nextPage, replace) {
      if (!listBox || loading && !replace) {
        return;
      }
      request?.abort();
      const seq = loadSeq += 1;
      loading = true;
      const controller = new AbortController();
      request = controller;
      if (replace) {
        setCount(0, true);
      }
      if (more) {
        more.disabled = true;
        more.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0628\u0627\u0631\u06AF\u0630\u0627\u0631\u06CC...";
      }
      try {
        const params = new URLSearchParams();
        if (query) {
          params.set("q", query);
        }
        params.set("page", String(nextPage));
        const res = await fetch(`/purchase-requests/catalog?${params.toString()}`, {
          headers: { Accept: "application/json" },
          signal: controller.signal
        });
        const payload = await res.json();
        if (seq !== loadSeq) {
          return;
        }
        if (!res.ok || !payload.ok) {
          throw new Error(payload.message || "\u0641\u0647\u0631\u0633\u062A \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
        }
        page = Number(payload.page) || nextPage;
        done = Boolean(payload.done);
        const products = payload.products || [];
        if (replace) {
          listBox.replaceChildren();
        }
        if (!products.length && (replace || !listBox.querySelector("[data-product-card]"))) {
          emptyCatalog(
            query ? "\u0645\u062D\u0635\u0648\u0644\u06CC \u0628\u0627 \u0627\u06CC\u0646 \u062C\u0633\u062A\u062C\u0648 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F" : "\u0645\u062D\u0635\u0648\u0644\u06CC \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F",
            query ? "\u0639\u0628\u0627\u0631\u062A \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646\u06CC\u062F \u06CC\u0627 \u06A9\u062F \u0645\u062D\u0635\u0648\u0644 \u0631\u0627 \u0628\u0646\u0648\u06CC\u0633\u06CC\u062F." : "\u0627\u06AF\u0631 \u0641\u0647\u0631\u0633\u062A \u062E\u0627\u0644\u06CC \u0627\u0633\u062A\u060C \u0627\u0628\u062A\u062F\u0627 \u0628\u0627\u06CC\u062F \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u062F\u0631 \u0628\u062E\u0634 \u062A\u0648\u0633\u0639\u0647\u200C\u062F\u0647\u0646\u062F\u0647 \u0633\u06CC\u0646\u06A9 \u0634\u0648\u0646\u062F."
          );
        } else {
          appendProducts(products);
        }
        setCount(Number(payload.total) || 0, false);
        paintList();
        if (more) {
          more.classList.toggle("hidden", done);
          more.disabled = false;
          more.textContent = "\u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0628\u06CC\u0634\u062A\u0631";
        }
      } catch (err) {
        if (err.name === "AbortError" || seq !== loadSeq) {
          return;
        }
        setCount(0, false);
        if (replace) {
          emptyCatalog("\u0641\u0647\u0631\u0633\u062A \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F", err instanceof Error ? err.message : "\u0628\u0639\u062F\u0627\u064B \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.");
        }
        if (more) {
          more.disabled = false;
          more.textContent = "\u062A\u0644\u0627\u0634 \u062F\u0648\u0628\u0627\u0631\u0647";
        }
      } finally {
        if (seq === loadSeq) {
          loading = false;
        }
      }
    }
    listBox?.addEventListener("click", (event) => {
      const button = event.target?.closest("[data-add-product]");
      const card = button?.closest("[data-product-card]");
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
    const ALLOWED = /* @__PURE__ */ new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"]);
    async function refreshCaptcha() {
      if (!captchaImage) {
        return;
      }
      try {
        const response = await fetch("/captcha", { headers: { Accept: "application/json" } });
        if (!response.ok) {
          return;
        }
        const data = await response.json();
        if (data.image) {
          captchaImage.src = data.image;
        }
      } catch {
      }
    }
    captchaRefresh?.addEventListener("click", () => {
      void refreshCaptcha();
    });
    function setFileError(message) {
      if (!fileError) {
        return;
      }
      fileError.textContent = message;
      fileError.classList.toggle("hidden", !message);
    }
    function setFormError(message, kind = "error") {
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
    function clearFiles() {
      pendingFiles.splice(0, pendingFiles.length);
      fileUrls.forEach((url) => URL.revokeObjectURL(url));
      fileUrls.clear();
    }
    function renderFiles() {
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
      remove.textContent = "\u062D\u0630\u0641";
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
    function fileMime(file) {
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
    function addFiles(list2) {
      setFileError("");
      const incoming = Array.from(list2);
      if (!incoming.length) {
        return;
      }
      const file = incoming[0];
      const mime = fileMime(file);
      if (!ALLOWED.has(mime)) {
        setFileError("\u0641\u0642\u0637 \u06CC\u06A9 \u062A\u0635\u0648\u06CC\u0631 (JPEG\u060C JPG\u060C PNG\u060C WEBP) \u06CC\u0627 PDF \u0645\u062C\u0627\u0632 \u0627\u0633\u062A.");
        return;
      }
      if (file.size > MAX_BYTES) {
        setFileError("\u062D\u062C\u0645 \u0641\u0627\u06CC\u0644 \u062D\u062F\u0627\u06A9\u062B\u0631 \u06F5 \u0645\u06AF\u0627\u0628\u0627\u06CC\u062A \u0627\u0633\u062A.");
        return;
      }
      if (incoming.length > MAX_FILES) {
        setFileError("\u0641\u0642\u0637 \u06CC\u06A9 \u0641\u0627\u06CC\u0644 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u067E\u06CC\u0648\u0633\u062A \u06A9\u0646\u06CC\u062F.");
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
    formEl.addEventListener("submit", (event) => {
      event.preventDefault();
      if (submitting) {
        return;
      }
      if (!canSubmit()) {
        setFormError("\u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u0645\u062D\u0635\u0648\u0644\u060C \u062A\u0648\u0636\u06CC\u062D \u06CC\u0627 \u067E\u06CC\u0648\u0633\u062A \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F.");
        return;
      }
      submitting = true;
      const idleLabels = submits.map((button) => button.textContent || "\u062B\u0628\u062A \u0633\u0641\u0627\u0631\u0634");
      submits.forEach((button) => {
        button.disabled = true;
        button.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0627\u0631\u0633\u0627\u0644...";
      });
      setFormError("");
      const body = new FormData();
      body.set("items", itemsField.value);
      body.set("note", noteField?.value || "");
      body.set("captcha", captchaField?.value || "");
      pendingFiles.forEach((file) => body.append("files", file, file.name));
      void (async () => {
        try {
          const res = await fetch("/checkout", {
            method: "POST",
            headers: { Accept: "application/json" },
            body
          });
          const payload = await res.json();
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
          clearFiles();
          renderFiles();
          render();
          await refreshCaptcha();
          setFormError("\u0633\u0641\u0627\u0631\u0634 \u0634\u0645\u0627 \u062B\u0628\u062A \u0634\u062F \u0648 \u0628\u0632\u0648\u062F\u06CC \u0647\u0645\u06A9\u0627\u0631\u0627\u0646 \u0645\u0627 \u0628\u0627 \u0634\u0645\u0627 \u062A\u0645\u0627\u0633 \u0645\u06CC\u06AF\u06CC\u0631\u0646\u062F.", "ok");
        } catch {
          setFormError("\u062B\u0628\u062A \u0633\u0641\u0627\u0631\u0634 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F \u0644\u0637\u0641\u0627 \u062F\u0642\u0627\u06CC\u0642\u06CC \u062F\u06CC\u06AF\u0631 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.");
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
  function WirePurchaseHistory() {
    const historyList = document.querySelector("[data-purchase-history-list]");
    const historyEmpty = document.querySelector("[data-purchase-history-empty]");
    const historyStatus = document.querySelector("[data-purchase-history-status]");
    const historyPager = document.querySelector("[data-purchase-history-pager]");
    const historyPageLabel = document.querySelector("[data-purchase-history-page-label]");
    const historyPrev = document.querySelector("[data-purchase-history-prev]");
    const historyNext = document.querySelector("[data-purchase-history-next]");
    const historySection = document.querySelector("[data-purchase-history]");
    if (!historyList) {
      return;
    }
    let historyPage = Math.max(1, Number(historySection?.getAttribute("data-history-page") || 1) || 1);
    let historyPageCount = Math.max(1, Number(historySection?.getAttribute("data-history-page-count") || 1) || 1);
    let historyTotal = Math.max(0, Number(historySection?.getAttribute("data-history-total") || 0) || 0);
    function formatHistoryTime(value) {
      if (!value) {
        return "";
      }
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("fa-IR");
    }
    function setHistoryStatus(message) {
      if (!historyStatus) {
        return;
      }
      historyStatus.textContent = message;
      historyStatus.classList.toggle("hidden", !message);
    }
    function buildHistoryItem(item) {
      const link = document.createElement("a");
      link.className = "block rounded-3xl border border-transparent bg-paper px-4 py-4 text-inherit no-underline hover:border-brand/20 hover:bg-brand-soft";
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
      const ratingLabel = rating >= 1 && rating <= 5 ? ` \xB7 ${"\u2605".repeat(rating)}${"\u2606".repeat(5 - rating)}` : "";
      meta.textContent = `${formatHistoryTime(item.createdAt)}${item.didarDealId ? " \xB7 \u062F\u06CC\u062F\u0627\u0631" : ""}${ratingLabel}`;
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
        row.textContent = `${line.title} \xD7 ${FaNumber(line.quantity)}${line.unit ? ` ${line.unit}` : ""}`;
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
        files.textContent = `${FaNumber(item.attachmentCount)} \u067E\u06CC\u0648\u0633\u062A \u2014 \u0645\u0634\u0627\u0647\u062F\u0647 \u062F\u0631 \u062C\u0632\u0626\u06CC\u0627\u062A`;
        link.append(files);
      }
      return link;
    }
    function renderHistoryPager(page, pageCount, total) {
      historyPage = page;
      historyPageCount = pageCount;
      historyTotal = total;
      if (historyPageLabel) {
        const totalLabel = total ? ` \xB7 ${FaNumber(total)} \u062F\u0631\u062E\u0648\u0627\u0633\u062A` : "";
        historyPageLabel.textContent = `\u0635\u0641\u062D\u0647 ${FaNumber(page)} \u0627\u0632 ${FaNumber(pageCount)}${totalLabel}`;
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
    function renderHistory(rows, page = historyPage, pageCount = historyPageCount, total = historyTotal) {
      historyList.replaceChildren();
      rows.forEach((item) => {
        historyList.append(buildHistoryItem(item));
      });
      historyEmpty?.classList.toggle("hidden", rows.length > 0);
      renderHistoryPager(page, pageCount, total);
    }
    async function loadHistory(page = historyPage) {
      setHistoryStatus("\u062F\u0631 \u062D\u0627\u0644 \u0628\u0627\u0631\u06AF\u0630\u0627\u0631\u06CC \u0633\u0648\u0627\u0628\u0642...");
      try {
        const params = new URLSearchParams({ page: String(page) });
        const res = await fetch(`/purchase-requests/history?${params.toString()}`, { headers: { Accept: "application/json" } });
        const payload = await res.json();
        if (!res.ok || !payload.ok || !Array.isArray(payload.requests)) {
          throw new Error(payload.message || "\u062F\u0631\u06CC\u0627\u0641\u062A \u0633\u0648\u0627\u0628\u0642 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
        }
        renderHistory(
          payload.requests,
          Number(payload.page) || page,
          Number(payload.pageCount) || 1,
          Number(payload.total) || payload.requests.length
        );
        setHistoryStatus("");
      } catch (err) {
        setHistoryStatus(err instanceof Error ? err.message : "\u062F\u0631\u06CC\u0627\u0641\u062A \u0633\u0648\u0627\u0628\u0642 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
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
  function WirePurchaseReview() {
    const root = document.querySelector("[data-purchase-review]");
    if (!root) {
      return;
    }
    const endpoint = String(root.dataset.reviewEndpoint || "").trim();
    const form = root.querySelector("[data-review-form]");
    const done = root.querySelector("[data-review-done]");
    const ratingInput = root.querySelector("[data-review-rating]");
    const commentField = root.querySelector("[data-review-comment]");
    const submitButton = root.querySelector("[data-review-submit]");
    const statusEl = root.querySelector("[data-review-status]");
    const starButtons = Array.from(root.querySelectorAll("[data-review-star]"));
    if (!endpoint || !form || !done || !ratingInput || !submitButton) {
      return;
    }
    const ratingField = ratingInput;
    const submitBtn = submitButton;
    let selectedRating = 0;
    let submitting = false;
    function setStatus(message, kind) {
      if (!statusEl) {
        return;
      }
      statusEl.textContent = message;
      statusEl.classList.toggle("hidden", !message);
      statusEl.dataset.kind = kind;
    }
    function renderStars() {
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
      submitBtn.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u062B\u0628\u062A...";
      void (async () => {
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              rating: selectedRating,
              review: commentField?.value.trim() || ""
            })
          });
          const payload = await res.json().catch(() => null);
          if (!res.ok || !payload?.ok) {
            throw new Error(payload?.message || "\u062B\u0628\u062A \u0627\u0645\u062A\u06CC\u0627\u0632 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
          }
          const rating = Number(payload.rating) || selectedRating;
          const review = String(payload.review || commentField?.value || "").trim();
          const starsHost = done.querySelector("p.text-2xl");
          if (starsHost) {
            starsHost.textContent = "\u2605".repeat(rating) + "\u2606".repeat(5 - rating);
          }
          const scoreHost = done.querySelector("p.text-sm.font-semibold");
          if (scoreHost) {
            scoreHost.textContent = `${rating.toLocaleString("fa-IR")} \u0627\u0632 \u06F5`;
          }
          let reviewParagraph = done.querySelector("[data-review-text]");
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
          setStatus(payload.message || "\u0627\u0645\u062A\u06CC\u0627\u0632 \u0634\u0645\u0627 \u062B\u0628\u062A \u0634\u062F.", "success");
        } catch (err) {
          setStatus(err instanceof Error ? err.message : "\u062B\u0628\u062A \u0627\u0645\u062A\u06CC\u0627\u0632 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.", "error");
        } finally {
          submitting = false;
          submitBtn.textContent = "\u062B\u0628\u062A \u0627\u0645\u062A\u06CC\u0627\u0632";
          renderStars();
        }
      })();
    });
    renderStars();
  }

  // src/client/catalog.ts
  function cartProduct(item) {
    return {
      id: item.id,
      title: item.title,
      code: item.code,
      unit: item.unit,
      unitPrice: ParseToman(item.priceLabel)
    };
  }
  function WireCatalogPage() {
    const root = document.querySelector("[data-catalog-page]");
    const grid = document.querySelector("[data-catalog-grid]");
    const empty = document.querySelector("[data-catalog-empty]");
    const count = document.querySelector("[data-catalog-count]");
    const heading = document.querySelector("[data-catalog-heading]");
    const crumb = document.querySelector("[data-catalog-breadcrumb]");
    const sidebar = document.querySelector("[data-catalog-sidebar]");
    const jsonNode = document.querySelector("[data-catalog-json]");
    const catsNode = document.querySelector("[data-catalog-cats]");
    if (!root || !grid || !jsonNode) {
      return;
    }
    const customerId = document.querySelector("[data-panel-cart]")?.getAttribute("data-customer-id") || "";
    let products = [];
    let categories = [];
    try {
      products = JSON.parse(jsonNode.textContent || "[]");
    } catch {
      products = [];
    }
    try {
      categories = JSON.parse(catsNode?.textContent || "[]");
    } catch {
      categories = [];
    }
    function selectionFromUrl() {
      const params = new URLSearchParams(window.location.search);
      const sub = params.get("sub") || "";
      const cat = params.get("cat") || "";
      if (sub) {
        for (const parent of categories) {
          const child = parent.children.find((item) => item.id === sub);
          if (child) {
            return {
              type: "child",
              id: child.id,
              title: child.title,
              parentId: parent.id,
              parentTitle: parent.title
            };
          }
        }
      }
      if (cat) {
        const parent = categories.find((item) => item.id === cat);
        if (parent) {
          return {
            type: "parent",
            id: parent.id,
            title: parent.title,
            parentId: parent.id,
            parentTitle: parent.title
          };
        }
      }
      return { type: "all", id: "", title: "\u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0645\u062D\u0635\u0648\u0644\u0627\u062A", parentId: "", parentTitle: "" };
    }
    let selected = selectionFromUrl();
    function fa2(value) {
      return value.toLocaleString("fa-IR");
    }
    function parentOf(id) {
      return categories.find((item) => item.id === id);
    }
    function viewMode() {
      if (selected.type === "child") {
        return "products";
      }
      if (selected.type === "parent") {
        const parent = parentOf(selected.id);
        if (parent && parent.children.length) {
          return "children";
        }
        return "products";
      }
      return categories.length ? "parents" : "products";
    }
    function filteredProducts() {
      if (selected.type === "all") {
        return products;
      }
      if (selected.type === "parent") {
        return products.filter((item) => item.parentId === selected.id);
      }
      return products.filter((item) => item.categoryId === selected.id);
    }
    function productCountForChild(parentId, childId) {
      return products.filter((item) => item.parentId === parentId && item.categoryId === childId).length;
    }
    function productCountForParent(parentId) {
      return products.filter((item) => item.parentId === parentId).length;
    }
    function categoryCard(href, title, meta) {
      const card = document.createElement("a");
      card.className = "club-card flex items-center justify-between gap-4 p-5 no-underline text-brand";
      card.href = href;
      const body = document.createElement("div");
      body.className = "min-w-0";
      const headingEl = document.createElement("h3");
      headingEl.className = "m-0 text-base font-bold";
      headingEl.textContent = title;
      const metaEl = document.createElement("p");
      metaEl.className = "mt-1 mb-0 text-sm text-muted";
      metaEl.textContent = meta;
      body.append(headingEl, metaEl);
      const caret = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      caret.setAttribute("viewBox", "0 0 24 24");
      caret.setAttribute("fill", "none");
      caret.setAttribute("stroke", "currentColor");
      caret.setAttribute("stroke-width", "1.8");
      caret.setAttribute("stroke-linecap", "round");
      caret.setAttribute("stroke-linejoin", "round");
      caret.setAttribute("aria-hidden", "true");
      caret.classList.add("size-5", "shrink-0", "text-brand/50");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "m14 6-6 6 6 6");
      caret.appendChild(path);
      card.append(body, caret);
      return card;
    }
    function productCard(item) {
      const card = document.createElement("article");
      card.className = "club-card p-5";
      const code = document.createElement("p");
      code.className = "m-0 text-[11px] font-bold tracking-[0.14em] text-brand/55";
      code.textContent = item.code;
      const title = document.createElement("h3");
      title.className = "mt-2 mb-1 text-base font-bold text-brand";
      title.textContent = item.title;
      const summary = document.createElement("p");
      summary.className = "mt-0 mb-4 text-sm leading-6 text-muted";
      summary.textContent = item.summary;
      const foot = document.createElement("div");
      foot.className = "flex items-end justify-between gap-3";
      const price = document.createElement("strong");
      price.className = "text-sm text-brand";
      price.textContent = item.priceLabel;
      const unit = document.createElement("span");
      unit.className = "text-xs text-muted";
      unit.textContent = item.unit;
      foot.append(price, unit);
      card.append(code, title, summary, foot);
      if (customerId) {
        card.append(CartAddControl(customerId, cartProduct(item)));
      }
      return card;
    }
    function crumbSep() {
      const sep = document.createElement("span");
      sep.className = "catalog-breadcrumb-sep";
      sep.setAttribute("aria-hidden", "true");
      sep.innerHTML = '<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg>';
      return sep;
    }
    function crumbLink(href, label, current) {
      if (current) {
        const span = document.createElement("span");
        span.setAttribute("aria-current", "page");
        span.textContent = label;
        return span;
      }
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      return link;
    }
    function paintBreadcrumb() {
      if (!crumb) {
        return;
      }
      crumb.replaceChildren();
      crumb.appendChild(crumbLink("/products", "\u0645\u062D\u0635\u0648\u0644\u0627\u062A", selected.type === "all"));
      if (selected.type === "parent") {
        crumb.append(crumbSep(), crumbLink(`/products?cat=${encodeURIComponent(selected.id)}`, selected.title, true));
        return;
      }
      if (selected.type === "child") {
        crumb.append(
          crumbSep(),
          crumbLink(`/products?cat=${encodeURIComponent(selected.parentId)}`, selected.parentTitle, false),
          crumbSep(),
          crumbLink(
            `/products?cat=${encodeURIComponent(selected.parentId)}&sub=${encodeURIComponent(selected.id)}`,
            selected.title,
            true
          )
        );
      }
    }
    function paintNav() {
      if (!sidebar) {
        return;
      }
      sidebar.querySelectorAll("[data-catalog-nav]").forEach((node) => {
        node.classList.remove("is-active");
      });
      const openId = selected.type === "all" ? "" : selected.type === "parent" ? selected.id : selected.parentId;
      sidebar.querySelectorAll("[data-catalog-nav-group]").forEach((group) => {
        const isOpen = openId !== "" && group.getAttribute("data-catalog-nav-group") === openId;
        group.classList.toggle("is-open", isOpen);
        group.querySelector("[data-catalog-toggle]")?.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });
      if (selected.type === "all") {
        sidebar.querySelector("[data-catalog-nav='all']")?.classList.add("is-active");
        return;
      }
      if (selected.type === "parent") {
        sidebar.querySelector(`[data-catalog-nav='parent'][data-id="${selected.id}"]`)?.classList.add("is-active");
        return;
      }
      sidebar.querySelector(`[data-catalog-nav='parent'][data-id="${selected.parentId}"]`)?.classList.add("is-active");
      sidebar.querySelector(`[data-catalog-nav='child'][data-id="${selected.id}"]`)?.classList.add("is-active");
    }
    function paint() {
      selected = selectionFromUrl();
      const mode = viewMode();
      if (heading) {
        heading.textContent = selected.title;
      }
      paintBreadcrumb();
      paintNav();
      grid.replaceChildren();
      if (mode === "parents") {
        categories.forEach((parent) => {
          const kids = parent.children.length;
          const meta = kids ? `${fa2(kids)} \u0632\u06CC\u0631\u062F\u0633\u062A\u0647` : `${fa2(productCountForParent(parent.id))} \u0645\u062D\u0635\u0648\u0644`;
          grid.appendChild(categoryCard(`/products?cat=${encodeURIComponent(parent.id)}`, parent.title, meta));
        });
        if (count) {
          count.textContent = categories.length ? `${fa2(categories.length)} \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC` : "";
        }
        empty?.classList.toggle("hidden", categories.length > 0);
        empty && (empty.textContent = "\u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC\u200C\u0627\u06CC \u0646\u06CC\u0633\u062A.");
        grid.classList.toggle("hidden", categories.length === 0);
        return;
      }
      if (mode === "children") {
        const parent = parentOf(selected.id);
        const children = parent?.children || [];
        children.forEach((child) => {
          const n = productCountForChild(selected.id, child.id);
          grid.appendChild(
            categoryCard(
              `/products?cat=${encodeURIComponent(selected.id)}&sub=${encodeURIComponent(child.id)}`,
              child.title,
              `${fa2(n)} \u0645\u062D\u0635\u0648\u0644`
            )
          );
        });
        if (count) {
          count.textContent = children.length ? `${fa2(children.length)} \u0632\u06CC\u0631\u062F\u0633\u062A\u0647` : "";
        }
        empty?.classList.toggle("hidden", children.length > 0);
        empty && (empty.textContent = "\u0632\u06CC\u0631\u062F\u0633\u062A\u0647\u200C\u0627\u06CC \u0646\u06CC\u0633\u062A.");
        grid.classList.toggle("hidden", children.length === 0);
        return;
      }
      const rows = filteredProducts();
      if (count) {
        count.textContent = rows.length ? `${fa2(rows.length)} \u0645\u062D\u0635\u0648\u0644 \u062F\u0631 \u0627\u06CC\u0646 \u0641\u0647\u0631\u0633\u062A` : "";
      }
      rows.forEach((item) => {
        grid.appendChild(productCard(item));
      });
      empty?.classList.toggle("hidden", rows.length > 0);
      empty && (empty.textContent = "\u062F\u0631 \u0627\u06CC\u0646 \u062F\u0633\u062A\u0647 \u0645\u062D\u0635\u0648\u0644\u06CC \u0646\u06CC\u0633\u062A.");
      grid.classList.toggle("hidden", rows.length === 0);
    }
    paint();
    sidebar?.querySelectorAll("[data-catalog-toggle]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const group = button.closest("[data-catalog-nav-group]");
        if (!group) {
          return;
        }
        const willOpen = !group.classList.contains("is-open");
        sidebar.querySelectorAll("[data-catalog-nav-group]").forEach((other) => {
          const open = willOpen && other === group;
          other.classList.toggle("is-open", open);
          other.querySelector("[data-catalog-toggle]")?.setAttribute("aria-expanded", open ? "true" : "false");
        });
      });
    });
    window.addEventListener(CART_CHANGED, paint);
  }

  // src/client/deal-workspace.ts
  function fa(value) {
    return Math.max(0, Math.round(value)).toLocaleString("fa-IR");
  }
  function readInitialItems() {
    const node = document.querySelector("[data-deal-items]");
    if (!node) {
      return [];
    }
    try {
      const parsed = JSON.parse(node.textContent || "[]");
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.map((row) => {
        const record = row && typeof row === "object" ? row : {};
        const id = String(record.id || "").trim();
        const quantity = Math.min(9999, Math.max(1, Math.floor(Number(record.quantity) || 0)));
        if (!id || !quantity) {
          return null;
        }
        return {
          id,
          title: String(record.title || "\u0645\u062D\u0635\u0648\u0644").trim() || "\u0645\u062D\u0635\u0648\u0644",
          quantity,
          unitPrice: Number(record.unitPrice) || 0,
          unit: String(record.unit || ""),
          code: String(record.code || "")
        };
      }).filter((item) => Boolean(item));
    } catch {
      return [];
    }
  }
  function itemsPayload(items) {
    return items.map((item) => ({ id: item.id, quantity: item.quantity }));
  }
  function WireDealWorkspace() {
    const root = document.querySelector("[data-deal-page]");
    if (!root) {
      return;
    }
    const catalogUrl = root.getAttribute("data-catalog-url") || "/staff/catalog";
    const itemsAction = root.getAttribute("data-items-action") || "";
    const invoiceAction = root.getAttribute("data-invoice-action") || "";
    const editor = document.querySelector("[data-deal-editor]");
    const catalogBox = document.querySelector("[data-deal-catalog]");
    const cartBox = document.querySelector("[data-deal-cart]");
    const emptyBox = document.querySelector("[data-deal-empty]");
    const totalBox = document.querySelector("[data-deal-total]");
    const countBox = document.querySelector("[data-deal-catalog-count]");
    const searchInput = document.querySelector("[data-deal-search]");
    const moreButton = document.querySelector("[data-deal-more]");
    const saveButton = document.querySelector("[data-deal-save]");
    const noteField = document.querySelector("[data-deal-note]");
    const expireField = document.querySelector("[data-deal-expire]");
    const errorBox = document.querySelector("[data-deal-error]");
    const items = readInitialItems();
    let page = 1;
    let query = "";
    let done = false;
    let loading = false;
    let loadSeq = 0;
    let timer = 0;
    let request = null;
    function setError(message) {
      if (!errorBox) {
        return;
      }
      errorBox.textContent = message;
      errorBox.classList.toggle("hidden", !message);
    }
    function openEditor() {
      editor?.classList.remove("hidden");
      document.body.classList.add("overflow-hidden");
      if (!catalogBox?.childElementCount) {
        void loadCatalog(1, true);
      }
      render();
    }
    function closeEditor() {
      editor?.classList.add("hidden");
      document.body.classList.remove("overflow-hidden");
      setError("");
    }
    function qtyOf(id) {
      return items.find((item) => item.id === id)?.quantity || 0;
    }
    function setQty(product, quantity) {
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
    function render() {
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
          totalBox.textContent = `\u062C\u0645\u0639: ${fa(total)} \u062A\u0648\u0645\u0627\u0646`;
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
          meta.textContent = [item.code ? `\u06A9\u062F ${item.code}` : "", item.unitPrice ? `${fa(item.unitPrice)} \u062A\u0648\u0645\u0627\u0646` : "\u0642\u06CC\u0645\u062A \u062A\u0648\u0627\u0641\u0642\u06CC", item.unit].filter(Boolean).join(" \xB7 ");
          copy.append(title, meta);
          const actions = document.createElement("div");
          actions.className = "flex items-center gap-1";
          const minus = document.createElement("button");
          minus.type = "button";
          minus.className = "grid size-8 place-items-center rounded-full bg-paper text-brand";
          minus.textContent = "\u2212";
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
      catalogBox?.querySelectorAll("[data-deal-product]").forEach((card) => {
        const id = card.getAttribute("data-product-id") || "";
        const quantity = qtyOf(id);
        const actions = card.querySelector("[data-deal-product-actions]");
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
          minus.textContent = "\u2212";
          minus.addEventListener("click", () => {
            const product = productFromCard2(card);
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
            const product = productFromCard2(card);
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
          add.textContent = "\u0627\u0641\u0632\u0648\u062F\u0646";
          add.addEventListener("click", () => {
            const product = productFromCard2(card);
            if (product) {
              setQty(product, 1);
            }
          });
          actions.appendChild(add);
        }
      });
    }
    function productFromCard2(card) {
      const id = card.getAttribute("data-product-id") || "";
      if (!id) {
        return null;
      }
      return {
        id,
        title: card.getAttribute("data-product-title") || "\u0645\u062D\u0635\u0648\u0644",
        code: card.getAttribute("data-product-code") || "",
        unit: card.getAttribute("data-product-unit") || "",
        unitPrice: Number(card.getAttribute("data-product-price") || 0) || 0
      };
    }
    function paintCatalog(list) {
      if (!catalogBox) {
        return;
      }
      catalogBox.replaceChildren();
      if (!list.length) {
        const empty = document.createElement("p");
        empty.className = "rounded-2xl bg-white px-4 py-8 text-center text-sm text-muted";
        empty.textContent = query ? "\u0645\u062D\u0635\u0648\u0644\u06CC \u0628\u0627 \u0627\u06CC\u0646 \u062C\u0633\u062A\u062C\u0648 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F." : "\u0645\u062D\u0635\u0648\u0644\u06CC \u062F\u0631 \u0641\u0647\u0631\u0633\u062A \u0646\u06CC\u0633\u062A.";
        catalogBox.appendChild(empty);
        return;
      }
      appendProducts(list);
    }
    function appendProducts(products) {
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
        meta.textContent = [item.code ? `\u06A9\u062F ${item.code}` : "", item.unitPrice ? `${fa(item.unitPrice)} \u062A\u0648\u0645\u0627\u0646` : "\u0642\u06CC\u0645\u062A \u062A\u0648\u0627\u0641\u0642\u06CC", item.unit].filter(Boolean).join(" \xB7 ");
        copy.append(title, meta);
        const actions = document.createElement("div");
        actions.dataset.dealProductActions = "";
        card.append(copy, actions);
        catalogBox.appendChild(card);
      }
      render();
    }
    async function loadCatalog(nextPage, replace) {
      if (loading) {
        return;
      }
      request?.abort();
      const seq = loadSeq += 1;
      loading = true;
      const controller = new AbortController();
      request = controller;
      if (countBox && replace) {
        countBox.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u062C\u0633\u062A\u062C\u0648...";
      }
      if (moreButton) {
        moreButton.disabled = true;
        moreButton.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0628\u0627\u0631\u06AF\u0630\u0627\u0631\u06CC...";
      }
      try {
        const params = new URLSearchParams();
        if (query) {
          params.set("q", query);
        }
        params.set("page", String(nextPage));
        const res = await fetch(`${catalogUrl}?${params.toString()}`, {
          headers: { Accept: "application/json" },
          signal: controller.signal
        });
        const payload = await res.json();
        if (seq !== loadSeq) {
          return;
        }
        if (!res.ok || payload.ok === false) {
          throw new Error(payload.message || "\u0641\u0647\u0631\u0633\u062A \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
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
          countBox.textContent = query ? `${fa(total)} \u0645\u062D\u0635\u0648\u0644 \u0628\u0631\u0627\u06CC \xAB${query}\xBB` : `${fa(total)} \u0645\u062D\u0635\u0648\u0644 \u062F\u0631 \u0641\u0647\u0631\u0633\u062A`;
        }
        if (moreButton) {
          moreButton.classList.toggle("hidden", done);
          moreButton.disabled = false;
          moreButton.textContent = "\u0645\u062D\u0635\u0648\u0644\u0627\u062A \u0628\u06CC\u0634\u062A\u0631";
        }
      } catch (err) {
        if (err.name === "AbortError") {
          return;
        }
        if (countBox && replace) {
          countBox.textContent = "\u0641\u0647\u0631\u0633\u062A \u0645\u062D\u0635\u0648\u0644\u0627\u062A \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.";
        }
        if (moreButton) {
          moreButton.disabled = false;
          moreButton.textContent = "\u062A\u0644\u0627\u0634 \u062F\u0648\u0628\u0627\u0631\u0647";
        }
      } finally {
        if (seq === loadSeq) {
          loading = false;
        }
      }
    }
    async function postJson(url, body, busy) {
      if (!url) {
        throw new Error("\u0645\u0633\u06CC\u0631 \u0639\u0645\u0644\u06CC\u0627\u062A \u0645\u0634\u062E\u0635 \u0646\u06CC\u0633\u062A.");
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
          body: JSON.stringify(body)
        });
        const payload = await res.json();
        if (!res.ok || !payload.ok) {
          throw new Error(payload.message || "\u0639\u0645\u0644\u06CC\u0627\u062A \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
        }
        window.location.assign(payload.redirect || window.location.pathname);
      } catch (err) {
        setError(err instanceof Error ? err.message : "\u0639\u0645\u0644\u06CC\u0627\u062A \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
        if (busy) {
          busy.disabled = false;
          busy.textContent = idle;
        }
      }
    }
    document.querySelectorAll("[data-deal-edit]").forEach((button) => {
      button.addEventListener("click", openEditor);
    });
    document.querySelectorAll("[data-deal-editor-close]").forEach((button) => {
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
      saveButton.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0630\u062E\u06CC\u0631\u0647...";
      void postJson(itemsAction, { items: itemsPayload(items) }, saveButton);
    });
    document.querySelectorAll("[data-deal-issue]").forEach((button) => {
      button.addEventListener("click", () => {
        const kind = button.getAttribute("data-deal-issue") || "proforma";
        const idle = button.textContent || "";
        button.disabled = true;
        button.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0635\u062F\u0648\u0631...";
        const body = {
          kind,
          note: noteField?.value || "",
          expireDays: Number(expireField?.value || 0) || 7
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

  // src/client/panel.ts
  (function() {
    const drawer = document.querySelector("[data-panel-drawer]");
    const backdrop = document.querySelector("[data-panel-backdrop]");
    const openButton = document.querySelector("[data-panel-open]");
    const searchInput = document.querySelector("[data-panel-search]");
    const emptyState = document.querySelector("[data-nav-empty]");
    const navItems = Array.from(document.querySelectorAll("[data-nav-item]"));
    const tabButtons = Array.from(document.querySelectorAll("[data-panel-tab]"));
    const pinButton = document.querySelector("[data-panel-pin]");
    const welcome = document.querySelector("[data-welcome]");
    const DRAWER_PIN_KEY = "damoon.panel.drawer-pinned";
    function applyDrawerPinned(pinned) {
      document.documentElement.classList.toggle("panel-nav-pinned", pinned);
      pinButton?.setAttribute("aria-pressed", pinned ? "true" : "false");
      pinButton?.classList.toggle("bg-white", pinned);
      pinButton?.classList.toggle("text-brand", pinned);
      pinButton?.classList.toggle("shadow-sm", pinned);
      pinButton?.classList.toggle("text-white/70", !pinned);
      pinButton?.setAttribute("title", pinned ? "\u0628\u0633\u062A\u0646 \u0645\u0646\u0648\u06CC \u062B\u0627\u0628\u062A" : "\u0628\u0627\u0632 \u0646\u06AF\u0647 \u062F\u0627\u0634\u062A\u0646 \u0645\u0646\u0648");
      pinButton?.setAttribute("aria-label", pinned ? "\u0628\u0633\u062A\u0646 \u0645\u0646\u0648\u06CC \u062B\u0627\u0628\u062A" : "\u0628\u0627\u0632 \u0646\u06AF\u0647 \u062F\u0627\u0634\u062A\u0646 \u0645\u0646\u0648");
    }
    applyDrawerPinned(window.localStorage.getItem(DRAWER_PIN_KEY) === "1");
    pinButton?.addEventListener("click", () => {
      const next = !document.documentElement.classList.contains("panel-nav-pinned");
      window.localStorage.setItem(DRAWER_PIN_KEY, next ? "1" : "0");
      applyDrawerPinned(next);
    });
    function debugEnabled(section) {
      if (document.body.getAttribute("data-debug-master") !== "1") {
        return false;
      }
      return document.body.getAttribute(`data-debug-${section}`) === "1";
    }
    function setDrawer(open) {
      document.body.classList.toggle("panel-nav-open", open);
    }
    function WireNewsFeed() {
      if (!debugEnabled("news")) {
        return;
      }
      const pane = document.querySelector("[data-news-pane]");
      const list = document.querySelector("[data-news-list]");
      const status = document.querySelector("[data-news-status]");
      const sentinel = document.querySelector("[data-news-sentinel]");
      if (!pane || !list || !sentinel) {
        return;
      }
      const newsPane = pane;
      const newsList = list;
      const newsSentinel = sentinel;
      let page = 0;
      let loading = false;
      let done = false;
      function setStatus(message, isError = false) {
        if (!status) {
          return;
        }
        status.textContent = message;
        status.classList.toggle("hidden", !message);
        status.classList.toggle("text-red-600", isError);
        status.classList.toggle("text-muted", !isError);
      }
      function appendPosts(posts) {
        posts.forEach((post) => {
          const article = document.createElement("article");
          article.className = "overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/15";
          const link = document.createElement("a");
          link.className = "block p-3 text-inherit no-underline hover:bg-white/10";
          link.href = post.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          if (post.image) {
            const img = document.createElement("img");
            img.src = post.image;
            img.alt = "";
            img.className = "mb-2 h-24 w-full rounded-xl object-cover";
            link.appendChild(img);
          }
          if (post.dateLabel) {
            const date = document.createElement("p");
            date.className = "m-0 text-[11px] font-semibold text-white/80";
            date.textContent = post.dateLabel;
            link.appendChild(date);
          }
          const title = document.createElement("p");
          title.className = "mt-1 mb-0 text-sm font-semibold leading-6 text-white";
          title.textContent = post.title;
          link.appendChild(title);
          if (post.excerpt) {
            const excerpt = document.createElement("p");
            excerpt.className = "mt-1 mb-0 line-clamp-2 text-xs leading-5 text-white/70";
            excerpt.textContent = post.excerpt;
            link.appendChild(excerpt);
          }
          article.appendChild(link);
          newsList.appendChild(article);
        });
      }
      async function loadNext() {
        if (loading || done) {
          return;
        }
        loading = true;
        setStatus(page === 0 ? "\u062F\u0631 \u062D\u0627\u0644 \u062F\u0631\u06CC\u0627\u0641\u062A \u0627\u062E\u0628\u0627\u0631..." : "\u062F\u0631 \u062D\u0627\u0644 \u0628\u0627\u0631\u06AF\u0630\u0627\u0631\u06CC \u0628\u06CC\u0634\u062A\u0631...");
        try {
          const res = await fetch(`/news?page=${page + 1}`, { headers: { Accept: "application/json" } });
          const payload = await res.json();
          if (!res.ok || !payload.ok) {
            throw new Error(payload.message || "\u0627\u062E\u0628\u0627\u0631 \u062F\u0627\u0645\u0648\u0646 \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
          }
          page = Number(payload.page) || page + 1;
          appendPosts(payload.posts || []);
          done = Boolean(payload.done) || !(payload.posts || []).length;
          if (!newsList.children.length) {
            setStatus("\u062E\u0628\u0631\u06CC \u0628\u0631\u0627\u06CC \u0646\u0645\u0627\u06CC\u0634 \u0646\u06CC\u0633\u062A.");
          } else {
            setStatus(done ? "\u0647\u0645\u0647 \u0627\u062E\u0628\u0627\u0631 \u0628\u0627\u0631\u06AF\u0630\u0627\u0631\u06CC \u0634\u062F." : "");
            if (!done && newsSentinel.getBoundingClientRect().bottom <= newsPane.getBoundingClientRect().bottom + 80) {
              window.requestAnimationFrame(() => {
                void loadNext();
              });
            }
          }
        } catch (err) {
          setStatus(err instanceof Error ? err.message : "\u0627\u062E\u0628\u0627\u0631 \u062F\u0627\u0645\u0648\u0646 \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.", true);
        } finally {
          loading = false;
        }
      }
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting) && !newsPane.classList.contains("hidden")) {
            void loadNext();
          }
        },
        { root: newsPane, rootMargin: "80px", threshold: 0.01 }
      );
      observer.observe(newsSentinel);
      window.addEventListener("damoon-news-open", () => {
        if (!page && !loading) {
          void loadNext();
        }
      });
    }
    function WireDidarSync() {
      const form = document.querySelector("[data-didar-sync]");
      const button = document.querySelector("[data-didar-sync-button]");
      const panel = document.querySelector("[data-didar-sync-panel]");
      const fill = document.querySelector("[data-didar-sync-fill]");
      const status = document.querySelector("[data-didar-sync-status]");
      if (!form || !button) {
        return;
      }
      const action = form.getAttribute("action") || "/developer/customers/sync";
      const idleLabel = button.textContent || "\u0633\u06CC\u0646\u06A9 \u06A9\u0631\u062F\u0646";
      const syncButton = button;
      function render(payload) {
        const running = Boolean(payload.running);
        const total = Number(payload.total) || 0;
        const upserted = Number(payload.upserted) || 0;
        const percent = total > 0 ? Math.min(100, Math.round(upserted / total * 100)) : running ? 8 : payload.done ? 100 : 0;
        syncButton.disabled = running || syncButton.hasAttribute("data-sync-locked");
        syncButton.textContent = running ? "\u062F\u0631 \u062D\u0627\u0644 \u0633\u06CC\u0646\u06A9..." : idleLabel;
        panel?.classList.toggle("hidden", !running && !payload.done && !payload.error);
        if (fill) {
          fill.style.width = `${percent}%`;
          fill.classList.toggle("animate-pulse", running && total === 0);
        }
        if (status) {
          status.textContent = payload.error || payload.message || "";
          status.classList.toggle("text-red-600", Boolean(payload.error));
          status.classList.toggle("text-muted", !payload.error);
        }
      }
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (syncButton.disabled) {
          return;
        }
        syncButton.disabled = true;
        render({ running: true, message: "\u0634\u0631\u0648\u0639 \u0633\u06CC\u0646\u06A9...", upserted: 0, total: 0, from: 0 });
        void (async () => {
          let from = 0;
          let last = { running: true, upserted: 0, total: 0, from: 0 };
          while (true) {
            try {
              const res = await fetch(action, {
                method: "POST",
                headers: {
                  Accept: "application/json",
                  "Content-Type": "application/json"
                },
                body: JSON.stringify({ from })
              });
              const payload = await res.json();
              last = { ...last, ...payload, from };
              render({ ...payload, running: payload.done ? false : true });
              if (payload.error || !res.ok) {
                throw new Error(payload.error || payload.message || "\u0633\u06CC\u0646\u06A9 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
              }
              if (payload.done) {
                window.setTimeout(() => {
                  window.location.reload();
                }, 700);
                return;
              }
              const next = Number(payload.nextFrom);
              if (!Number.isFinite(next) || next <= from) {
                throw new Error("\u0627\u062F\u0627\u0645\u0647 \u0633\u06CC\u0646\u06A9 \u0627\u0632 \u062F\u06CC\u062F\u0627\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
              }
              from = next;
            } catch (err) {
              const message = err instanceof Error ? err.message : "\u0633\u06CC\u0646\u06A9 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.";
              render({
                ...last,
                running: true,
                error: "",
                done: false,
                message: `${message} \u06CC\u06A9 \u062F\u0642\u06CC\u0642\u0647 \u0648\u0642\u0641\u0647\u060C \u0627\u062F\u0627\u0645\u0647 \u0627\u0632 \u0631\u062F\u06CC\u0641 ${from.toLocaleString("fa-IR")}...`
              });
              await new Promise((resolve) => window.setTimeout(resolve, 6e4));
            }
          }
        })();
      });
    }
    function WireDeveloperLive() {
      if (!debugEnabled("developer")) {
        return;
      }
      const stats = Array.from(document.querySelectorAll("[data-live-stat]"));
      const canvas = document.querySelector("[data-live-metrics-canvas]");
      if (!stats.length && !canvas) {
        return;
      }
      const history = [];
      const maxPoints = 24;
      function drawChart(total) {
        if (!canvas) {
          return;
        }
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          return;
        }
        const width = canvas.clientWidth || 320;
        const height = canvas.clientHeight || 120;
        if (canvas.width !== width) {
          canvas.width = width;
        }
        if (canvas.height !== height) {
          canvas.height = height;
        }
        history.push(total);
        if (history.length > maxPoints) {
          history.shift();
        }
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "#f4f7fb";
        ctx.fillRect(0, 0, width, height);
        const max = Math.max(...history, 1);
        const step = width / Math.max(history.length - 1, 1);
        ctx.strokeStyle = "#0f4c81";
        ctx.lineWidth = 2;
        ctx.beginPath();
        history.forEach((value, index) => {
          const x = index * step;
          const y = height - value / max * (height - 12) - 6;
          if (index === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        });
        ctx.stroke();
      }
      async function refresh() {
        try {
          const res = await fetch("/developer/live-stats", { headers: { Accept: "application/json" } });
          const payload = await res.json();
          if (!res.ok || !payload.ok || !payload.stats) {
            return;
          }
          for (const [key, value] of Object.entries(payload.stats)) {
            const node = document.querySelector(`[data-live-stat="${key}"]`);
            if (node) {
              node.textContent = Number(value || 0).toLocaleString("fa-IR");
            }
          }
          drawChart(Number(payload.stats.members) || 0);
        } catch {
        }
      }
      void refresh();
      window.setInterval(() => {
        void refresh();
      }, 1e4);
    }
    function WireBaleMessenger() {
      const pageRoot = document.querySelector("[data-bale-page]");
      if (!pageRoot) {
        return;
      }
      const sendForm = document.querySelector("[data-bale-send-form]");
      const syncForm = document.querySelector("[data-bale-sync-form]");
      const filterForm = document.querySelector("[data-bale-filter-form]");
      const filterReset = document.querySelector("[data-bale-filter-reset]");
      const sendButton = document.querySelector("[data-bale-send-button]");
      const syncButton = document.querySelector("[data-bale-sync-button]");
      const filterButton = document.querySelector("[data-bale-filter-button]");
      const list = document.querySelector("[data-bale-list]");
      const empty = document.querySelector("[data-bale-empty]");
      const feedback = document.querySelector("[data-bale-feedback]");
      const summary = document.querySelector("[data-bale-summary]");
      const pagination = document.querySelector("[data-bale-pagination]");
      const pagePrev = document.querySelector("[data-bale-page-prev]");
      const pageNext = document.querySelector("[data-bale-page-next]");
      const pageLabel = document.querySelector("[data-bale-page-label]");
      const textInput = document.querySelector("#bale-text");
      const usersFilterForm = document.querySelector("[data-bale-users-filter-form]");
      const usersFilterReset = document.querySelector("[data-bale-users-filter-reset]");
      const usersFilterButton = document.querySelector("[data-bale-users-filter-button]");
      const usersList = document.querySelector("[data-bale-users-list]");
      const usersEmpty = document.querySelector("[data-bale-users-empty]");
      const usersSummary = document.querySelector("[data-bale-users-summary]");
      const usersPagination = document.querySelector("[data-bale-users-pagination]");
      const usersPagePrev = document.querySelector("[data-bale-users-page-prev]");
      const usersPageNext = document.querySelector("[data-bale-users-page-next]");
      const usersPageLabel = document.querySelector("[data-bale-users-page-label]");
      const hideCommandsInput = document.querySelector("[data-bale-hide-commands]");
      const HIDE_COMMANDS_KEY = "damoon-bale-hide-commands";
      const state = {
        direction: filterForm?.querySelector('[name="direction"]')?.value || "",
        status: filterForm?.querySelector('[name="status"]')?.value || "",
        chatId: filterForm?.querySelector('[name="chatId"]')?.value.trim() || "",
        q: filterForm?.querySelector('[name="q"]')?.value.trim() || "",
        hideCommands: hideCommandsInput?.checked ?? true,
        page: 1,
        limit: 10
      };
      const initialParams = new URLSearchParams(window.location.search);
      state.page = Math.max(1, Number(initialParams.get("page")) || 1);
      state.limit = Math.min(50, Math.max(5, Number(initialParams.get("limit")) || 10));
      if (initialParams.has("hideCommands")) {
        state.hideCommands = initialParams.get("hideCommands") !== "0";
      } else {
        const storedHideCommands = window.localStorage.getItem(HIDE_COMMANDS_KEY);
        state.hideCommands = storedHideCommands == null ? true : storedHideCommands === "1";
      }
      if (hideCommandsInput) {
        hideCommandsInput.checked = state.hideCommands;
      }
      const usersState = {
        q: usersFilterForm?.querySelector('[name="q"]')?.value.trim() || "",
        phone: usersFilterForm?.querySelector('[name="phone"]')?.value.trim() || "",
        chatId: usersFilterForm?.querySelector('[name="chatId"]')?.value.trim() || "",
        step: usersFilterForm?.querySelector('[name="step"]')?.value || "",
        page: Math.max(1, Number(initialParams.get("usersPage")) || 1),
        limit: Math.min(50, Math.max(5, Number(initialParams.get("usersLimit")) || 10))
      };
      function readFiltersFromForm() {
        return {
          direction: filterForm?.querySelector('[name="direction"]')?.value || "",
          status: filterForm?.querySelector('[name="status"]')?.value || "",
          chatId: filterForm?.querySelector('[name="chatId"]')?.value.trim() || "",
          q: filterForm?.querySelector('[name="q"]')?.value.trim() || "",
          hideCommands: hideCommandsInput?.checked ?? true,
          page: state.page,
          limit: state.limit
        };
      }
      function showFeedback(ok, message) {
        if (!feedback || !message) {
          return;
        }
        feedback.textContent = message;
        feedback.classList.remove("hidden", "bg-red-50", "text-red-700", "bg-emerald-50", "text-emerald-800");
        feedback.classList.add(ok ? "bg-emerald-50" : "bg-red-50", ok ? "text-emerald-800" : "text-red-700");
      }
      function formatTime(value) {
        const date = value instanceof Date ? value : new Date(value);
        return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("fa-IR");
      }
      function formatCount(value) {
        return Math.max(0, Number(value) || 0).toLocaleString("fa-IR");
      }
      function buildItem(item) {
        const row = document.createElement("article");
        const outgoing = item.direction === "out";
        row.className = outgoing ? "rounded-2xl bg-brand-soft px-4 py-4 ring-1 ring-brand/25" : "rounded-2xl bg-emerald-50 px-4 py-4 ring-1 ring-emerald-200/80";
        row.dataset.baleItem = "";
        row.dataset.id = item.id;
        row.dataset.direction = item.direction;
        const top = document.createElement("div");
        top.className = "flex flex-wrap items-start justify-between gap-3";
        const body = document.createElement("div");
        body.className = "min-w-0";
        const title = document.createElement("p");
        title.className = "m-0 text-sm font-bold";
        title.dataset.baleTitle = "";
        title.textContent = outgoing ? `\u0627\u0631\u0633\u0627\u0644 \u0628\u0647 ${item.chatTitle || item.chatId}` : `\u062F\u0631\u06CC\u0627\u0641\u062A \u0627\u0632 ${item.senderLabel || item.senderName || item.chatTitle || item.chatId}`;
        const text = document.createElement("p");
        text.className = "mt-1 mb-0 text-sm leading-6 text-ink/80";
        text.dataset.baleText = "";
        text.textContent = item.text;
        body.append(title, text);
        const badge = document.createElement("span");
        badge.className = outgoing ? "shrink-0 rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold text-white" : "shrink-0 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white";
        badge.dataset.baleBadge = "";
        badge.textContent = outgoing ? "\u0627\u0631\u0633\u0627\u0644\u06CC" : "\u062F\u0631\u06CC\u0627\u0641\u062A\u06CC";
        top.append(body, badge);
        const meta = document.createElement("p");
        meta.className = "mt-2 mb-0 text-[11px] text-muted";
        meta.dataset.baleMeta = "";
        if (outgoing && item.status === "failed") {
          const error = document.createElement("span");
          error.className = "font-semibold text-red-600";
          error.dataset.baleError = "";
          error.textContent = item.error || "\u0627\u0631\u0633\u0627\u0644 \u0646\u0627\u0645\u0648\u0641\u0642";
          meta.append(error, document.createTextNode(" \xB7 "));
        }
        const chat = document.createElement("span");
        chat.dir = "ltr";
        chat.textContent = `chat_id: ${item.chatId}`;
        meta.append(chat, document.createTextNode(" \xB7 "));
        const time = document.createElement("time");
        time.dateTime = String(item.createdAt || "");
        time.textContent = formatTime(item.createdAt);
        meta.append(time);
        row.append(top, meta);
        return row;
      }
      function buildUserItem(user) {
        const row = document.createElement("article");
        row.className = "rounded-2xl bg-paper px-4 py-4";
        row.dataset.baleUserItem = "";
        row.dataset.id = user.id;
        const top = document.createElement("div");
        top.className = "flex flex-wrap items-start justify-between gap-3";
        const body = document.createElement("div");
        body.className = "min-w-0";
        const name = document.createElement("p");
        name.className = "m-0 text-sm font-bold";
        name.dataset.baleUserName = "";
        name.textContent = user.displayName || user.baleUserId;
        const metaLine2 = document.createElement("p");
        metaLine2.className = "mt-1 mb-0 text-sm leading-6 text-ink/80";
        metaLine2.dataset.baleUserMeta = "";
        const phonePart = user.phoneNumber || "\u0634\u0645\u0627\u0631\u0647 \u062B\u0628\u062A \u0646\u0634\u062F\u0647";
        const usernamePart = user.username ? ` \xB7 ${user.username.startsWith("@") ? user.username : `@${user.username}`}` : "";
        metaLine2.innerHTML = `<span dir="ltr">${phonePart}</span>${usernamePart}`;
        body.append(name, metaLine2);
        const badge = document.createElement("span");
        badge.className = user.onboardingStep === "done" ? "shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800" : "shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800";
        badge.dataset.baleUserStep = "";
        badge.textContent = user.onboardingLabel || user.onboardingStep;
        top.append(body, badge);
        const foot = document.createElement("p");
        foot.className = "mt-2 mb-0 text-[11px] text-muted";
        foot.dataset.baleUserFoot = "";
        const lastMessage = user.lastMessageAt ? ` \xB7 \u0622\u062E\u0631\u06CC\u0646 \u067E\u06CC\u0627\u0645 ${formatTime(user.lastMessageAt)}` : "";
        foot.innerHTML = `<span dir="ltr">user_id: ${user.baleUserId}</span> \xB7 <span dir="ltr">chat_id: ${user.chatId}</span> \xB7 ${formatCount(user.messageCount)} \u067E\u06CC\u0627\u0645${lastMessage}`;
        row.append(top, foot);
        return row;
      }
      function renderUsers(payload) {
        const users = Array.isArray(payload.users) ? payload.users : [];
        const total = Number(payload.total) || 0;
        const page = Number(payload.page) || 1;
        const limit = Number(payload.limit) || usersState.limit;
        const pageCount = Math.max(1, Number(payload.pageCount) || 1);
        usersState.page = page;
        usersState.limit = limit;
        if (usersList) {
          usersList.replaceChildren();
          users.forEach((user) => {
            usersList.append(buildUserItem(user));
          });
        }
        usersEmpty?.classList.toggle("hidden", total > 0);
        const fromItem = total === 0 ? 0 : (page - 1) * limit + 1;
        const toItem = Math.min(page * limit, total);
        if (usersSummary) {
          usersSummary.innerHTML = total > 0 ? `<span>\u0646\u0645\u0627\u06CC\u0634 ${formatCount(fromItem)} \u062A\u0627 ${formatCount(toItem)} \u0627\u0632 ${formatCount(total)} \u06A9\u0627\u0631\u0628\u0631</span><span>\u0635\u0641\u062D\u0647 ${formatCount(page)} \u0627\u0632 ${formatCount(pageCount)}</span>` : `<span>\u06A9\u0627\u0631\u0628\u0631\u06CC \u062B\u0628\u062A \u0646\u0634\u062F\u0647 \u0627\u0633\u062A</span><span>\u0635\u0641\u062D\u0647 ${formatCount(page)} \u0627\u0632 ${formatCount(pageCount)}</span>`;
        }
        usersPagination?.classList.toggle("hidden", pageCount <= 1);
        if (usersPageLabel) {
          usersPageLabel.textContent = `\u0635\u0641\u062D\u0647 ${formatCount(page)} \u0627\u0632 ${formatCount(pageCount)}`;
        }
        if (usersPagePrev) {
          usersPagePrev.disabled = page <= 1;
        }
        if (usersPageNext) {
          usersPageNext.disabled = page >= pageCount;
        }
      }
      function readUsersFiltersFromForm() {
        return {
          q: usersFilterForm?.querySelector('[name="q"]')?.value.trim() || "",
          phone: usersFilterForm?.querySelector('[name="phone"]')?.value.trim() || "",
          chatId: usersFilterForm?.querySelector('[name="chatId"]')?.value.trim() || "",
          step: usersFilterForm?.querySelector('[name="step"]')?.value || "",
          page: usersState.page,
          limit: usersState.limit
        };
      }
      function usersQuery(filters) {
        const params = new URLSearchParams();
        if (filters.q) {
          params.set("q", filters.q);
        }
        if (filters.phone) {
          params.set("phone", filters.phone);
        }
        if (filters.chatId) {
          params.set("chatId", filters.chatId);
        }
        if (filters.step) {
          params.set("step", filters.step);
        }
        params.set("page", String(filters.page));
        params.set("limit", String(filters.limit));
        return params.toString();
      }
      async function loadUsers(next = {}) {
        Object.assign(usersState, next);
        const query = usersQuery(usersState);
        const url = `/developer/bale-messenger/users?${query}`;
        if (usersFilterButton) {
          usersFilterButton.disabled = true;
        }
        usersPagePrev?.setAttribute("disabled", "true");
        usersPageNext?.setAttribute("disabled", "true");
        try {
          const res = await fetch(url, { headers: { Accept: "application/json" } });
          const payload = await res.json();
          if (!res.ok || !payload.ok) {
            throw new Error(payload.message || "\u062F\u0631\u06CC\u0627\u0641\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
          }
          renderUsers(payload);
        } catch (err) {
          showFeedback(false, err instanceof Error ? err.message : "\u062F\u0631\u06CC\u0627\u0641\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
        } finally {
          if (usersFilterButton) {
            usersFilterButton.disabled = false;
          }
        }
      }
      function renderHistory(payload) {
        const messages = Array.isArray(payload.messages) ? payload.messages : [];
        const total = Number(payload.total) || 0;
        const page = Number(payload.page) || 1;
        const limit = Number(payload.limit) || state.limit;
        const pageCount = Math.max(1, Number(payload.pageCount) || 1);
        state.page = page;
        state.limit = limit;
        if (list) {
          list.replaceChildren();
          messages.forEach((item) => {
            list.append(buildItem(item));
          });
        }
        empty?.classList.toggle("hidden", total > 0);
        const fromItem = total === 0 ? 0 : (page - 1) * limit + 1;
        const toItem = Math.min(page * limit, total);
        if (summary) {
          summary.innerHTML = total > 0 ? `<span>\u0646\u0645\u0627\u06CC\u0634 ${formatCount(fromItem)} \u062A\u0627 ${formatCount(toItem)} \u0627\u0632 ${formatCount(total)} \u067E\u06CC\u0627\u0645</span><span>\u0635\u0641\u062D\u0647 ${formatCount(page)} \u0627\u0632 ${formatCount(pageCount)}</span>` : `<span>\u067E\u06CC\u0627\u0645\u06CC \u0628\u0627 \u0627\u06CC\u0646 \u0641\u06CC\u0644\u062A\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F</span><span>\u0635\u0641\u062D\u0647 ${formatCount(page)} \u0627\u0632 ${formatCount(pageCount)}</span>`;
        }
        pagination?.classList.toggle("hidden", pageCount <= 1);
        if (pageLabel) {
          pageLabel.textContent = `\u0635\u0641\u062D\u0647 ${formatCount(page)} \u0627\u0632 ${formatCount(pageCount)}`;
        }
        if (pagePrev) {
          pagePrev.disabled = page <= 1;
        }
        if (pageNext) {
          pageNext.disabled = page >= pageCount;
        }
      }
      function historyQuery(filters) {
        const params = new URLSearchParams();
        if (filters.direction) {
          params.set("direction", filters.direction);
        }
        if (filters.status) {
          params.set("status", filters.status);
        }
        if (filters.chatId) {
          params.set("chatId", filters.chatId);
        }
        if (filters.q) {
          params.set("q", filters.q);
        }
        params.set("hideCommands", filters.hideCommands ? "1" : "0");
        params.set("page", String(filters.page));
        params.set("limit", String(filters.limit));
        return params.toString();
      }
      async function loadHistory(next = {}) {
        Object.assign(state, next);
        window.localStorage.setItem(HIDE_COMMANDS_KEY, state.hideCommands ? "1" : "0");
        if (hideCommandsInput) {
          hideCommandsInput.checked = state.hideCommands;
        }
        const query = historyQuery(state);
        const url = `/developer/bale-messenger/messages?${query}`;
        if (filterButton) {
          filterButton.disabled = true;
        }
        pagePrev?.setAttribute("disabled", "true");
        pageNext?.setAttribute("disabled", "true");
        try {
          const res = await fetch(url, { headers: { Accept: "application/json" } });
          const payload = await res.json();
          if (!res.ok || !payload.ok) {
            throw new Error(payload.message || "\u062F\u0631\u06CC\u0627\u0641\u062A \u0633\u0648\u0627\u0628\u0642 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
          }
          renderHistory(payload);
          const nextUrl = query ? `/developer/bale-messenger?${query}` : "/developer/bale-messenger";
          window.history.replaceState(null, "", nextUrl);
        } catch (err) {
          showFeedback(false, err instanceof Error ? err.message : "\u062F\u0631\u06CC\u0627\u0641\u062A \u0633\u0648\u0627\u0628\u0642 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
        } finally {
          if (filterButton) {
            filterButton.disabled = false;
          }
        }
      }
      function encodeFormBody(form) {
        const params = new URLSearchParams();
        for (const [key, value] of new FormData(form).entries()) {
          if (typeof value === "string") {
            params.append(key, value);
          }
        }
        return params;
      }
      async function postForm(form) {
        const res = await fetch(form.action, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
          },
          body: encodeFormBody(form)
        });
        return await res.json();
      }
      filterForm?.addEventListener("submit", (event) => {
        event.preventDefault();
        const filters = readFiltersFromForm();
        void loadHistory({ ...filters, page: 1 });
      });
      filterReset?.addEventListener("click", () => {
        if (!filterForm) {
          return;
        }
        filterForm.querySelector('[name="q"]').value = "";
        filterForm.querySelector('[name="chatId"]').value = "";
        filterForm.querySelector('[name="direction"]').value = "";
        filterForm.querySelector('[name="status"]').value = "";
        if (hideCommandsInput) {
          hideCommandsInput.checked = true;
        }
        window.localStorage.setItem(HIDE_COMMANDS_KEY, "1");
        void loadHistory({ direction: "", status: "", chatId: "", q: "", hideCommands: true, page: 1 });
      });
      hideCommandsInput?.addEventListener("change", () => {
        const hideCommands = hideCommandsInput.checked;
        window.localStorage.setItem(HIDE_COMMANDS_KEY, hideCommands ? "1" : "0");
        void loadHistory({ hideCommands, page: 1 });
      });
      pagePrev?.addEventListener("click", () => {
        if (state.page <= 1) {
          return;
        }
        void loadHistory({ page: state.page - 1 });
      });
      pageNext?.addEventListener("click", () => {
        void loadHistory({ page: state.page + 1 });
      });
      usersFilterForm?.addEventListener("submit", (event) => {
        event.preventDefault();
        const filters = readUsersFiltersFromForm();
        void loadUsers({ ...filters, page: 1 });
      });
      usersFilterReset?.addEventListener("click", () => {
        if (!usersFilterForm) {
          return;
        }
        usersFilterForm.querySelector('[name="q"]').value = "";
        usersFilterForm.querySelector('[name="phone"]').value = "";
        usersFilterForm.querySelector('[name="chatId"]').value = "";
        usersFilterForm.querySelector('[name="step"]').value = "";
        void loadUsers({ q: "", phone: "", chatId: "", step: "", page: 1 });
      });
      usersPagePrev?.addEventListener("click", () => {
        if (usersState.page <= 1) {
          return;
        }
        void loadUsers({ page: usersState.page - 1 });
      });
      usersPageNext?.addEventListener("click", () => {
        void loadUsers({ page: usersState.page + 1 });
      });
      sendForm?.addEventListener("submit", (event) => {
        event.preventDefault();
        if (sendButton?.disabled) {
          return;
        }
        const idleLabel = sendButton?.textContent || "\u0627\u0631\u0633\u0627\u0644 \u062F\u0631 \u0628\u0644\u0647";
        if (sendButton) {
          sendButton.disabled = true;
          sendButton.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0627\u0631\u0633\u0627\u0644...";
        }
        void (async () => {
          try {
            const payload = await postForm(sendForm);
            showFeedback(Boolean(payload.ok), payload.message || (payload.ok ? "\u067E\u06CC\u0627\u0645 \u0627\u0631\u0633\u0627\u0644 \u0634\u062F." : "\u0627\u0631\u0633\u0627\u0644 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F."));
            if (payload.ok) {
              if (textInput) {
                textInput.value = "";
              }
              void loadHistory({ page: 1 });
            }
          } catch {
            showFeedback(false, "\u0627\u0631\u0633\u0627\u0644 \u067E\u06CC\u0627\u0645 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
          } finally {
            if (sendButton) {
              sendButton.disabled = false;
              sendButton.textContent = idleLabel;
            }
          }
        })();
      });
      syncForm?.addEventListener("submit", (event) => {
        event.preventDefault();
        if (syncButton?.disabled) {
          return;
        }
        const idleLabel = syncButton?.textContent || "\u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u06A9\u0627\u0631\u0628\u0631\u0627\u0646";
        if (syncButton) {
          syncButton.disabled = true;
          syncButton.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC...";
        }
        void (async () => {
          try {
            const payload = await postForm(syncForm);
            showFeedback(Boolean(payload.ok), payload.message || (payload.ok ? "\u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0627\u0646\u062C\u0627\u0645 \u0634\u062F." : "\u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F."));
            if (payload.ok) {
              void loadHistory({ page: 1 });
              void loadUsers({ page: 1 });
            }
          } catch {
            showFeedback(false, "\u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
          } finally {
            if (syncButton) {
              syncButton.disabled = false;
              syncButton.textContent = idleLabel;
            }
          }
        })();
      });
      const supportForm = document.querySelector("[data-bale-support-form]");
      const supportSave = document.querySelector("[data-bale-support-save]");
      const supportClear = document.querySelector("[data-bale-support-clear]");
      const supportInput = document.querySelector("#bale-support-chat-id");
      const webhookForm = document.querySelector("[data-bale-webhook-form]");
      const webhookButton = document.querySelector("[data-bale-webhook-button]");
      supportForm?.addEventListener("submit", (event) => {
        event.preventDefault();
        const submitter = event.submitter;
        const isClear = submitter?.name === "clear";
        const idleSaveLabel = supportSave?.textContent || "\u0630\u062E\u06CC\u0631\u0647";
        if (supportSave) {
          supportSave.disabled = true;
          supportSave.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u0630\u062E\u06CC\u0631\u0647...";
        }
        supportClear?.setAttribute("disabled", "true");
        void (async () => {
          try {
            const body = encodeFormBody(supportForm);
            if (isClear) {
              body.set("clear", "1");
            }
            const res = await fetch(supportForm.action, {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
              },
              body
            });
            const payload = await res.json();
            showFeedback(Boolean(payload.ok), payload.message || (payload.ok ? "\u0630\u062E\u06CC\u0631\u0647 \u0634\u062F." : "\u0630\u062E\u06CC\u0631\u0647 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F."));
            if (payload.ok && supportInput) {
              supportInput.value = String(payload.supportChatId || "");
              window.location.reload();
            }
          } catch {
            showFeedback(false, "\u0630\u062E\u06CC\u0631\u0647 \u0622\u06CC\u062F\u06CC \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
          } finally {
            if (supportSave) {
              supportSave.disabled = false;
              supportSave.textContent = idleSaveLabel;
            }
            supportClear?.removeAttribute("disabled");
          }
        })();
      });
      webhookForm?.addEventListener("submit", (event) => {
        event.preventDefault();
        if (webhookButton?.disabled) {
          return;
        }
        const idleLabel = webhookButton?.textContent || "\u062B\u0628\u062A \u0645\u062C\u062F\u062F Webhook";
        if (webhookButton) {
          webhookButton.disabled = true;
          webhookButton.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u062B\u0628\u062A...";
        }
        void (async () => {
          try {
            const payload = await postForm(webhookForm);
            showFeedback(Boolean(payload.ok), payload.message || (payload.ok ? "Webhook \u062B\u0628\u062A \u0634\u062F." : "\u062B\u0628\u062A webhook \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F."));
            if (payload.ok) {
              window.location.reload();
            }
          } catch {
            showFeedback(false, "\u062B\u0628\u062A webhook \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
          } finally {
            if (webhookButton) {
              webhookButton.disabled = false;
              webhookButton.textContent = idleLabel;
            }
          }
        })();
      });
    }
    openButton?.addEventListener("click", () => setDrawer(true));
    backdrop?.addEventListener("click", () => setDrawer(false));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        setDrawer(false);
      }
    });
    WireDidarSync();
    WireDeveloperLive();
    WireBaleMessenger();
    function WireWebhookLogs() {
      const pageRoot = document.querySelector("[data-webhook-logs-page]");
      if (!pageRoot) {
        return;
      }
      const feedback = pageRoot.querySelector("[data-webhook-copy-feedback]");
      let feedbackTimer = 0;
      function showFeedback(message, ok = true) {
        if (!feedback) {
          return;
        }
        feedback.textContent = message;
        feedback.classList.remove("hidden", "bg-emerald-50", "text-emerald-800", "bg-red-50", "text-red-700");
        feedback.classList.add(ok ? "bg-emerald-50" : "bg-red-50", ok ? "text-emerald-800" : "text-red-700");
        if (feedbackTimer) {
          window.clearTimeout(feedbackTimer);
        }
        feedbackTimer = window.setTimeout(() => {
          feedback.classList.add("hidden");
        }, 2600);
      }
      async function copyText(text) {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "true");
        area.style.position = "fixed";
        area.style.left = "-9999px";
        document.body.appendChild(area);
        area.select();
        const copied = document.execCommand("copy");
        area.remove();
        return copied;
      }
      pageRoot.addEventListener("click", (event) => {
        const button = event.target?.closest("[data-webhook-log-copy]");
        if (!button || button.disabled) {
          return;
        }
        const id = String(button.getAttribute("data-webhook-log-copy") || "").trim();
        if (!id) {
          return;
        }
        const idleLabel = button.textContent || "\u06A9\u067E\u06CC \u0644\u0627\u06AF";
        button.disabled = true;
        button.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u06A9\u067E\u06CC...";
        void (async () => {
          try {
            const res = await fetch(`/developer/webhook-logs/${encodeURIComponent(id)}`, {
              headers: { Accept: "application/json" }
            });
            const payload = await res.json();
            if (!res.ok || !payload.ok || !payload.copyText) {
              throw new Error(payload.message || "\u062F\u0631\u06CC\u0627\u0641\u062A \u0644\u0627\u06AF \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
            }
            const copied = await copyText(payload.copyText);
            if (!copied) {
              throw new Error("\u06A9\u067E\u06CC \u062F\u0631 \u06A9\u0644\u06CC\u067E\u200C\u0628\u0648\u0631\u062F \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.");
            }
            showFeedback("\u0644\u0627\u06AF \u06A9\u067E\u06CC \u0634\u062F \u2014 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u062F\u0631 \u0686\u062A \u0628\u0686\u0633\u0628\u0627\u0646\u06CC\u062F.", true);
          } catch (err) {
            showFeedback(err instanceof Error ? err.message : "\u06A9\u067E\u06CC \u0644\u0627\u06AF \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.", false);
          } finally {
            button.disabled = false;
            button.textContent = idleLabel;
          }
        })();
      });
    }
    WireWebhookLogs();
    function WireDeveloperDocs() {
      const pageRoot = document.querySelector("[data-developer-docs]");
      if (!pageRoot) {
        return;
      }
      const feedback = pageRoot.querySelector("[data-docs-copy-feedback]");
      let feedbackTimer = 0;
      pageRoot.addEventListener("click", (event) => {
        const button = event.target?.closest("[data-docs-copy]");
        if (!button) {
          return;
        }
        const text = String(button.getAttribute("data-docs-copy") || "").trim();
        if (!text) {
          return;
        }
        void (async () => {
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(text);
            } else {
              const area = document.createElement("textarea");
              area.value = text;
              area.setAttribute("readonly", "true");
              area.style.position = "fixed";
              area.style.left = "-9999px";
              document.body.appendChild(area);
              area.select();
              document.execCommand("copy");
              area.remove();
            }
            if (feedback) {
              feedback.textContent = "\u06A9\u067E\u06CC \u0634\u062F.";
              feedback.classList.remove("hidden", "bg-red-50", "text-red-700");
              feedback.classList.add("bg-emerald-50", "text-emerald-800");
              if (feedbackTimer) {
                window.clearTimeout(feedbackTimer);
              }
              feedbackTimer = window.setTimeout(() => {
                feedback.classList.add("hidden");
              }, 2200);
            }
          } catch {
            if (feedback) {
              feedback.textContent = "\u06A9\u067E\u06CC \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.";
              feedback.classList.remove("hidden", "bg-emerald-50", "text-emerald-800");
              feedback.classList.add("bg-red-50", "text-red-700");
            }
          }
        })();
      });
    }
    WireDeveloperDocs();
    document.querySelector("[data-panel-search-form]")?.addEventListener("submit", (event) => {
      event.preventDefault();
    });
    searchInput?.addEventListener("input", () => {
      const query = searchInput.value.trim();
      let visible = 0;
      navItems.forEach((item) => {
        const match = !query || String(item.dataset.navLabel || "").includes(query);
        item.classList.toggle("hidden", !match);
        if (match) {
          visible += 1;
        }
      });
      emptyState?.classList.toggle("hidden", Boolean(visible || !query));
    });
    tabButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const tab = button.getAttribute("data-panel-tab");
        tabButtons.forEach((item) => {
          const active = item === button;
          item.classList.toggle("bg-white", active);
          item.classList.toggle("text-brand", active);
          item.classList.toggle("shadow-sm", active);
          item.classList.toggle("font-semibold", active);
          item.classList.toggle("text-white/70", !active);
        });
        document.querySelectorAll("[data-panel-pane]").forEach((pane) => {
          pane.classList.toggle("hidden", pane.getAttribute("data-panel-pane") !== tab);
        });
        if (tab === "news") {
          window.dispatchEvent(new Event("damoon-news-open"));
        }
      });
    });
    if (welcome && window.localStorage.getItem("damoon-panel-welcome-hidden") === "1") {
      welcome.classList.add("hidden");
      document.querySelector("[data-stats-grid]")?.classList.add("xl:col-span-12");
    }
    document.querySelector("[data-welcome-hide]")?.addEventListener("click", () => {
      welcome?.classList.add("hidden");
      document.querySelector("[data-stats-grid]")?.classList.add("xl:col-span-12");
      window.localStorage.setItem("damoon-panel-welcome-hidden", "1");
    });
    document.querySelector("[data-welcome-start]")?.addEventListener("click", () => {
      document.querySelector("[data-welcome-steps]")?.classList.remove("hidden");
    });
    WirePanelCart();
    WireCatalogPage();
    WirePurchaseForm();
    WirePurchaseHistory();
    WirePurchaseReview();
    WireDealWorkspace();
    WireNewsFeed();
  })();
})();
