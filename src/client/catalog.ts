/** Accordion for the catalog sidebar tree; cards, breadcrumb, and the product table are server-rendered. */
export function WireCatalogPage(): void {
  const sidebar = document.querySelector<HTMLElement>("[data-catalog-sidebar]");
  if (!sidebar) {
    return;
  }

  function setOpen(group: Element, open: boolean): void {
    group.classList.toggle("is-open", open);
    group.querySelector(":scope > .catalog-nav-parent > [data-catalog-toggle]")?.setAttribute("aria-expanded", open ? "true" : "false");
  }

  sidebar.querySelectorAll("[data-catalog-toggle]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const group = button.closest("[data-catalog-nav-group]");
      if (!group?.parentElement) {
        return;
      }
      const willOpen = !group.classList.contains("is-open");
      for (const sibling of Array.from(group.parentElement.children)) {
        if (sibling.matches("[data-catalog-nav-group]")) {
          setOpen(sibling, willOpen && sibling === group);
        }
      }
    });
  });

  const scroller = sidebar.querySelector<HTMLElement>(".catalog-sidebar-scroll");
  const active = Array.from(sidebar.querySelectorAll<HTMLElement>(".catalog-nav-link.is-active")).pop();
  if (scroller && active) {
    const offset = active.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTop += offset - scroller.clientHeight / 2 + active.offsetHeight / 2;
  }
}
