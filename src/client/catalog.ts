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

type DemoCategory = {
  id: string;
  title: string;
  children: Array<{ id: string; title: string }>;
};

type Selection = {
  type: "all" | "parent" | "child";
  id: string;
  title: string;
  parentId: string;
  parentTitle: string;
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
  const crumb = document.querySelector<HTMLElement>("[data-catalog-breadcrumb]");
  const sidebar = document.querySelector<HTMLElement>("[data-catalog-sidebar]");
  const jsonNode = document.querySelector("[data-catalog-json]");
  const catsNode = document.querySelector("[data-catalog-cats]");
  if (!root || !grid || !jsonNode) {
    return;
  }

  const customerId = document.querySelector<HTMLElement>("[data-panel-cart]")?.getAttribute("data-customer-id") || "";

  let products: DemoProduct[] = [];
  let categories: DemoCategory[] = [];
  try {
    products = JSON.parse(jsonNode.textContent || "[]") as DemoProduct[];
  } catch {
    products = [];
  }
  try {
    categories = JSON.parse(catsNode?.textContent || "[]") as DemoCategory[];
  } catch {
    categories = [];
  }

  function selectionFromUrl(): Selection {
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
            parentTitle: parent.title,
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
          parentTitle: parent.title,
        };
      }
    }
    return { type: "all", id: "", title: "دسته‌بندی محصولات", parentId: "", parentTitle: "" };
  }

  let selected = selectionFromUrl();

  function fa(value: number): string {
    return value.toLocaleString("fa-IR");
  }

  function parentOf(id: string): DemoCategory | undefined {
    return categories.find((item) => item.id === id);
  }

  function viewMode(): "parents" | "children" | "products" {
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

  function filteredProducts(): DemoProduct[] {
    if (selected.type === "all") {
      return products;
    }
    if (selected.type === "parent") {
      return products.filter((item) => item.parentId === selected.id);
    }
    return products.filter((item) => item.categoryId === selected.id);
  }

  function productCountForChild(parentId: string, childId: string): number {
    return products.filter((item) => item.parentId === parentId && item.categoryId === childId).length;
  }

  function productCountForParent(parentId: string): number {
    return products.filter((item) => item.parentId === parentId).length;
  }

  function categoryCard(href: string, title: string, meta: string): HTMLAnchorElement {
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

  function productCard(item: DemoProduct): HTMLElement {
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

  function crumbSep(): HTMLElement {
    const sep = document.createElement("span");
    sep.className = "catalog-breadcrumb-sep";
    sep.setAttribute("aria-hidden", "true");
    sep.innerHTML =
      '<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg>';
    return sep;
  }

  function crumbLink(href: string, label: string, current: boolean): HTMLElement {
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

  function paintBreadcrumb(): void {
    if (!crumb) {
      return;
    }
    crumb.replaceChildren();
    crumb.appendChild(crumbLink("/products", "محصولات", selected.type === "all"));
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

  function paintNav(): void {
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

  function paint(): void {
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
        const meta = kids
          ? `${fa(kids)} زیردسته`
          : `${fa(productCountForParent(parent.id))} محصول`;
        grid.appendChild(categoryCard(`/products?cat=${encodeURIComponent(parent.id)}`, parent.title, meta));
      });
      if (count) {
        count.textContent = categories.length ? `${fa(categories.length)} دسته‌بندی` : "";
      }
      empty?.classList.toggle("hidden", categories.length > 0);
      empty && (empty.textContent = "دسته‌بندی‌ای نیست.");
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
            `${fa(n)} محصول`
          )
        );
      });
      if (count) {
        count.textContent = children.length ? `${fa(children.length)} زیردسته` : "";
      }
      empty?.classList.toggle("hidden", children.length > 0);
      empty && (empty.textContent = "زیردسته‌ای نیست.");
      grid.classList.toggle("hidden", children.length === 0);
      return;
    }

    const rows = filteredProducts();
    if (count) {
      count.textContent = rows.length ? `${fa(rows.length)} محصول در این فهرست` : "";
    }
    rows.forEach((item) => {
      grid.appendChild(productCard(item));
    });
    empty?.classList.toggle("hidden", rows.length > 0);
    empty && (empty.textContent = "در این دسته محصولی نیست.");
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
