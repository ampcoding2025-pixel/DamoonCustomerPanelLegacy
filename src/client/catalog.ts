import { CART_CHANGED, CartAddControl, ParseToman, type CartItem } from "./cart";

type DemoProduct = {
  id: string;
  title: string;
  code: string;
  unit: string;
  priceLabel: string;
  categoryId: string;
  parentId: string;
  summary: string;
};

function cartProduct(item: DemoProduct): Omit<CartItem, "quantity"> {
  return {
    id: item.id,
    title: item.title,
    code: item.code,
    unit: item.unit,
    unitPrice: ParseToman(item.priceLabel),
  };
}

/** Filters dummy catalog products when a category accordion item is selected. */
export function WireCatalogPage(): void {
  const root = document.querySelector<HTMLElement>("[data-catalog-page]");
  const grid = document.querySelector<HTMLElement>("[data-catalog-grid]");
  const empty = document.querySelector<HTMLElement>("[data-catalog-empty]");
  const count = document.querySelector<HTMLElement>("[data-catalog-count]");
  const heading = document.querySelector<HTMLElement>("[data-catalog-heading]");
  const jsonNode = document.querySelector("[data-catalog-json]");
  if (!root || !grid || !jsonNode) {
    return;
  }

  const customerId = document.querySelector<HTMLElement>("[data-panel-cart]")?.getAttribute("data-customer-id") || "";

  let products: DemoProduct[] = [];
  try {
    products = JSON.parse(jsonNode.textContent || "[]") as DemoProduct[];
  } catch {
    products = [];
  }

  let selected: { type: "all" | "parent" | "child"; id: string; title: string } = {
    type: "all",
    id: "",
    title: "همه محصولات",
  };

  function fa(value: number): string {
    return value.toLocaleString("fa-IR");
  }

  function filtered(): DemoProduct[] {
    if (selected.type === "all") {
      return products;
    }
    if (selected.type === "parent") {
      return products.filter((item) => item.parentId === selected.id);
    }
    return products.filter((item) => item.categoryId === selected.id);
  }

  function paint(): void {
    const rows = filtered();
    if (heading) {
      heading.textContent = selected.title;
    }
    if (count) {
      count.textContent = rows.length ? `${fa(rows.length)} محصول در این فهرست` : "";
    }
    grid.replaceChildren();
    rows.forEach((item) => {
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
      grid.appendChild(card);
    });
    empty?.classList.toggle("hidden", rows.length > 0);
    grid.classList.toggle("hidden", rows.length === 0);
  }

  function markActive(): void {
    root.querySelectorAll("[data-catalog-all], [data-catalog-parent], [data-catalog-child]").forEach((node) => {
      node.classList.remove("bg-brand-soft", "bg-brand/10", "font-semibold");
    });
    if (selected.type === "all") {
      root.querySelector("[data-catalog-all]")?.classList.add("bg-brand-soft", "font-semibold");
      return;
    }
    const selector =
      selected.type === "parent"
        ? `[data-catalog-parent][data-id="${selected.id}"]`
        : `[data-catalog-child][data-id="${selected.id}"]`;
    root.querySelector(selector)?.classList.add("bg-brand-soft", "font-semibold");
  }

  root.querySelector("[data-catalog-all]")?.addEventListener("click", () => {
    selected = { type: "all", id: "", title: "همه محصولات" };
    markActive();
    paint();
  });

  root.querySelectorAll<HTMLElement>("[data-catalog-group]").forEach((group) => {
    const parent = group.querySelector<HTMLButtonElement>("[data-catalog-parent]");
    const children = group.querySelector<HTMLElement>("[data-catalog-children]");
    const caret = group.querySelector(".catalog-caret");
    if (!parent || !children) {
      return;
    }
    parent.addEventListener("click", () => {
      const open = parent.getAttribute("aria-expanded") === "true";
      const nextOpen = !open;
      root.querySelectorAll<HTMLElement>("[data-catalog-group]").forEach((other) => {
        if (other === group) {
          return;
        }
        other.querySelector("[data-catalog-parent]")?.setAttribute("aria-expanded", "false");
        other.querySelector("[data-catalog-children]")?.classList.add("hidden");
        other.querySelector(".catalog-caret")?.classList.remove("rotate-180");
      });
      parent.setAttribute("aria-expanded", nextOpen ? "true" : "false");
      children.classList.toggle("hidden", !nextOpen);
      caret?.classList.toggle("rotate-180", nextOpen);
      selected = {
        type: "parent",
        id: parent.getAttribute("data-id") || "",
        title: parent.getAttribute("data-title") || "دسته",
      };
      markActive();
      paint();
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-catalog-child]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      selected = {
        type: "child",
        id: button.getAttribute("data-id") || "",
        title: button.getAttribute("data-title") || "زیردسته",
      };
      const group = button.closest("[data-catalog-group]");
      group?.querySelector("[data-catalog-parent]")?.setAttribute("aria-expanded", "true");
      group?.querySelector("[data-catalog-children]")?.classList.remove("hidden");
      markActive();
      paint();
    });
  });

  markActive();
  paint();
  window.addEventListener(CART_CHANGED, paint);
}
