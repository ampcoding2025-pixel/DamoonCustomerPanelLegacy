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

function stepper(customerId: string, item: CartItem): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "flex items-center gap-1";
  const minus = document.createElement("button");
  minus.type = "button";
  minus.className = "grid size-8 place-items-center rounded-full bg-brand-soft text-base font-bold text-brand hover:bg-line";
  minus.setAttribute("aria-label", "کاهش تعداد");
  minus.textContent = "−";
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
  plus.setAttribute("aria-label", "افزودن");
  plus.textContent = "+";
  plus.addEventListener("click", (event) => {
    event.stopPropagation();
    SetCartQty(customerId, item, item.quantity + 1);
  });
  wrap.append(minus, label, plus);
  return wrap;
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
