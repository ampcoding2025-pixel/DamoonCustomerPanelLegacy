export type CartItem = {
  id: string;
  title: string;
  quantity: number;
  unitPrice: number;
  unit: string;
  code: string;
};

export const CART_CHANGED = "damoon-cart-changed";

/** Must match `CATALOG_ITEM_PREFIX` in `src/utils/product-catalog.ts`. */
export const CATALOG_ITEM_PREFIX = "catalog:";

export function CartStorageKey(customerId: string): string {
  return `damoon.purchase.cart:${customerId || "guest"}`;
}

export function FaNumber(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString("fa-IR");
}

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Parses a Persian/English price label into a rial integer. */
export function ParseRial(label: string): number {
  let normalized = "";
  for (const char of label) {
    const fa = FA_DIGITS.indexOf(char);
    const ar = AR_DIGITS.indexOf(char);
    normalized += fa >= 0 ? String(fa) : ar >= 0 ? String(ar) : char;
  }
  return Number(normalized.replace(/[^\d]/g, "")) || 0;
}

export function CartMetaLine(item: { code?: string; unit?: string; unitPrice?: number; stock?: string }): string {
  const parts: string[] = [];
  if (item.code) {
    parts.push(`کد ${item.code}`);
  }
  parts.push(item.unitPrice ? `${FaNumber(item.unitPrice)} ریال` : "قیمت توافقی");
  if (item.unit) {
    parts.push(item.unit);
  }
  if (item.stock) {
    parts.push(`موجودی ${item.stock}`);
  }
  return parts.join(" · ");
}

export function ReadCart(customerId: string): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CartStorageKey(customerId));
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

export function WriteCart(customerId: string, items: CartItem[]): void {
  const key = CartStorageKey(customerId);
  const next = JSON.stringify(items);
  if (window.localStorage.getItem(key) === next) {
    return;
  }
  window.localStorage.setItem(key, next);
  window.dispatchEvent(new Event(CART_CHANGED));
}

export function ClearCart(customerId: string): void {
  const key = CartStorageKey(customerId);
  if (!window.localStorage.getItem(key)) {
    return;
  }
  window.localStorage.removeItem(key);
  window.dispatchEvent(new Event(CART_CHANGED));
}

/** Adds, updates, or removes a cart line. Quantity 0 removes the item. */
export function SetCartQty(customerId: string, product: Omit<CartItem, "quantity">, quantity: number): void {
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
      code: product.code,
    });
  }
  WriteCart(customerId, items);
}

/** Same cap as the server (ParsePurchaseItems). */
export const MAX_CART_QTY = 9999;

/** Typed quantity → integer: Persian/Arabic digits and thousands separators allowed; null when there is no number. */
export function ParseQty(text: string): number | null {
  const digits = String(text)
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\s,٬،]/g, "");
  if (!/^\d+$/.test(digits)) {
    return null;
  }
  return Math.min(MAX_CART_QTY, Number(digits));
}

/**
 * − [typed quantity] + control used everywhere a cart quantity is shown.
 * The number is an editable field: it commits on Enter or blur (not per keystroke, so re-renders never steal focus);
 * 0 removes the item, an empty or invalid entry restores the previous value.
 */
export function QtyStepper(quantity: number, onChange: (next: number) => void, size: "sm" | "md" = "sm"): HTMLElement {
  const box = size === "md" ? "size-9" : "size-8";
  const wrap = document.createElement("div");
  wrap.className = "flex shrink-0 items-center gap-1";
  // Steppers sit inside clickable rows (search results, cart lines): keep their clicks to themselves.
  wrap.addEventListener("click", (event) => event.stopPropagation());

  const button = (label: string, text: string, cls: string, delta: number) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `grid ${box} shrink-0 place-items-center rounded-full text-base font-bold ${cls}`;
    b.setAttribute("aria-label", label);
    b.textContent = text;
    b.addEventListener("click", () => onChange(Math.min(MAX_CART_QTY, Math.max(0, quantity + delta))));
    return b;
  };

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.maxLength = 6;
  input.className = `h-8 w-16 rounded-full border border-brand/15 bg-white px-1 text-center text-sm font-bold text-brand outline-none focus:border-brand focus:ring-2 focus:ring-brand/20`;
  input.value = FaNumber(quantity);
  input.setAttribute("aria-label", `تعداد (حداکثر ${FaNumber(MAX_CART_QTY)})`);
  input.title = "تعداد را تایپ کنید و Enter بزنید";
  // Last applied value: Enter commits, then the blur's change event must not commit the same number again.
  let applied = quantity;
  const reset = () => {
    input.value = FaNumber(applied);
  };
  const commit = () => {
    const next = ParseQty(input.value);
    if (next === null || next === applied) {
      reset();
      return;
    }
    applied = next;
    input.value = FaNumber(next);
    onChange(next);
  };
  input.addEventListener("focus", () => input.select());
  input.addEventListener("change", commit);
  input.addEventListener("keydown", (event) => {
    // Keep keys away from the search box, product grid and surrounding forms.
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
      input.blur();
    } else if (event.key === "Escape") {
      reset();
      input.blur();
    }
  });

  wrap.append(
    button("کاهش تعداد", "−", "bg-brand-soft text-brand hover:bg-line", -1),
    input,
    button("افزایش تعداد", "+", "bg-brand text-white hover:bg-brand-dark", 1)
  );
  return wrap;
}

function stepper(customerId: string, item: CartItem): HTMLElement {
  return QtyStepper(item.quantity, (next) => SetCartQty(customerId, item, next));
}

/** Add-to-cart button that turns into a quantity stepper after the item is in the cart. */
export function CartAddControl(customerId: string, product: Omit<CartItem, "quantity">): HTMLElement {
  const current = ReadCart(customerId).find((item) => item.id === product.id);
  if (!current) {
    const button = document.createElement("button");
    button.type = "button";
    button.className =
      "mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark";
    button.textContent = "افزودن به سبد خرید";
    button.addEventListener("click", () => {
      SetCartQty(customerId, product, 1);
    });
    return button;
  }

  const wrap = document.createElement("div");
  wrap.className = "mt-4 flex items-center justify-between gap-3";
  const note = document.createElement("span");
  note.className = "text-xs font-semibold text-brand";
  note.textContent = "در سبد";
  wrap.append(note, stepper(customerId, current));
  return wrap;
}

/** Header cart that stays in sync across panel pages via localStorage. */
export function WirePanelCart(): void {
  const root = document.querySelector<HTMLElement>("[data-panel-cart]");
  const toggle = document.querySelector<HTMLButtonElement>("[data-panel-cart-toggle]");
  const panel = document.querySelector<HTMLElement>("[data-panel-cart-panel]");
  const list = document.querySelector<HTMLElement>("[data-panel-cart-list]");
  const empty = document.querySelector<HTMLElement>("[data-panel-cart-empty]");
  const badge = document.querySelector<HTMLElement>("[data-panel-cart-badge]");
  const total = document.querySelector<HTMLElement>("[data-panel-cart-total]");
  const checkoutWrap = document.querySelector<HTMLElement>("[data-panel-cart-checkout-wrap]");
  if (!root || !toggle || !panel || !list) {
    return;
  }

  const customerId = root.getAttribute("data-customer-id") || "";
  if (customerId && root.hasAttribute("data-clear-cart")) {
    ClearCart(customerId);
    root.removeAttribute("data-clear-cart");
  }

  function isOpen(): boolean {
    return !panel!.classList.contains("hidden");
  }

  function setOpen(open: boolean): void {
    panel!.classList.toggle("hidden", !open);
    toggle!.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function render(): void {
    const items = ReadCart(customerId);
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    const money = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

    if (badge) {
      badge.textContent = FaNumber(count);
      badge.classList.toggle("hidden", count < 1);
    }

    list!.replaceChildren();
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
      remove.textContent = "حذف";
      remove.addEventListener("click", (event) => {
        event.stopPropagation();
        SetCartQty(customerId, item, 0);
      });
      top.append(copy, remove);
      const bottom = document.createElement("div");
      bottom.className = "mt-3 flex items-center justify-between gap-3";
      const lineTotal = document.createElement("span");
      lineTotal.className = "text-xs font-semibold text-brand";
      lineTotal.textContent = item.unitPrice ? `${FaNumber(item.unitPrice * item.quantity)} ریال` : "قیمت توافقی";
      bottom.append(stepper(customerId, item), lineTotal);
      row.append(top, bottom);
      list!.appendChild(row);
    });

    empty?.classList.toggle("hidden", items.length > 0);
    checkoutWrap?.classList.toggle("hidden", items.length === 0);
    if (total) {
      total.classList.toggle("hidden", items.length === 0);
      total.textContent = money > 0 ? `جمع تقریبی: ${FaNumber(money)} ریال` : items.length ? "قیمت این سفارش پس از بررسی کارشناس اعلام می‌شود." : "";
    }
  }

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    setOpen(!isOpen());
  });

  document.addEventListener("click", (event) => {
    if (!root.contains(event.target as Node)) {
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
