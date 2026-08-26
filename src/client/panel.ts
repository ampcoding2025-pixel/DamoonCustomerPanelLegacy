(function () {
  const drawer = document.querySelector("[data-panel-drawer]");
  const backdrop = document.querySelector("[data-panel-backdrop]");
  const openButton = document.querySelector("[data-panel-open]");
  const searchInput = document.querySelector<HTMLInputElement>("[data-panel-search]");
  const emptyState = document.querySelector("[data-nav-empty]");
  const navItems = Array.from(document.querySelectorAll<HTMLElement>("[data-nav-item]"));
  const tabButtons = Array.from(document.querySelectorAll<HTMLElement>("[data-panel-tab]"));
  const welcome = document.querySelector("[data-welcome]");

  function setDrawer(open: boolean): void {
    document.body.classList.toggle("panel-nav-open", open);
  }

  interface DidarSyncStatus {
    ok?: boolean;
    running?: boolean;
    upserted?: number;
    total?: number;
    message?: string;
    error?: string;
    done?: boolean;
  }

  function wirePurchaseForm(): void {
    const form = document.querySelector<HTMLFormElement>("[data-purchase-form]");
    const hidden = document.querySelector<HTMLInputElement>("[data-purchase-items]");
    const cart = document.querySelector("[data-purchase-cart]");
    const empty = document.querySelector("[data-purchase-empty]");
    const submit = document.querySelector<HTMLButtonElement>("[data-purchase-submit]");
    if (!form || !hidden || !cart) {
      return;
    }

    const itemsField = hidden;
    const cartBox = cart;
    const items: Array<{ id: string; title: string; quantity: number }> = [];

    function toDigits(value: string): number {
      const normalized = value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
      return Math.max(1, Math.floor(Number(normalized) || 1));
    }

    function renderCart(): void {
      itemsField.value = JSON.stringify(items.map((item) => ({ id: item.id, quantity: item.quantity })));
      cartBox.innerHTML = "";
      items.forEach((item, index) => {
        const row = document.createElement("div");
        row.className = "flex items-center justify-between gap-3 rounded-2xl bg-paper px-3 py-3";
        const label = document.createElement("span");
        label.className = "min-w-0 text-sm font-medium";
        label.textContent = `${item.title} × ${item.quantity.toLocaleString("fa-IR")}`;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "text-xs font-semibold text-red-600 hover:text-red-700";
        remove.textContent = "حذف";
        remove.addEventListener("click", () => {
          items.splice(index, 1);
          renderCart();
        });
        row.append(label, remove);
        cartBox.appendChild(row);
      });
      empty?.classList.toggle("hidden", items.length > 0);
      if (submit) {
        submit.disabled = items.length === 0;
      }
    }

    document.querySelectorAll<HTMLButtonElement>("[data-add-product]").forEach((button) => {
      button.addEventListener("click", () => {
        const id = button.getAttribute("data-product-id") || "";
        const title = button.getAttribute("data-product-title") || "محصول";
        if (!id) {
          return;
        }
        const qtyNode = document.querySelector<HTMLInputElement>(`[data-qty="${CSS.escape(id)}"]`);
        const quantity = toDigits(qtyNode?.value || "1");
        const existing = items.find((item) => item.id === id);
        if (existing) {
          existing.quantity = Math.min(9999, existing.quantity + quantity);
        } else {
          items.push({ id, title, quantity });
        }
        renderCart();
      });
    });

    form.addEventListener("submit", (event) => {
      if (!items.length) {
        event.preventDefault();
      }
    });
  }

  function wireNewsFeed(): void {
    const pane = document.querySelector<HTMLElement>("[data-news-pane]");
    const list = document.querySelector<HTMLElement>("[data-news-list]");
    const status = document.querySelector<HTMLElement>("[data-news-status]");
    const sentinel = document.querySelector<HTMLElement>("[data-news-sentinel]");
    if (!pane || !list || !sentinel) {
      return;
    }

    const newsPane = pane;
    const newsList = list;
    const newsSentinel = sentinel;
    let page = 0;
    let loading = false;
    let done = false;

    function setStatus(message: string, isError = false): void {
      if (!status) {
        return;
      }
      status.textContent = message;
      status.classList.toggle("hidden", !message);
      status.classList.toggle("text-red-600", isError);
      status.classList.toggle("text-muted", !isError);
    }

    function appendPosts(posts: Array<{ id: number; title: string; excerpt: string; dateLabel: string; url: string; image: string }>): void {
      posts.forEach((post) => {
        const article = document.createElement("article");
        article.className = "overflow-hidden rounded-2xl bg-paper";
        const link = document.createElement("a");
        link.className = "block p-3 text-inherit no-underline";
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
          date.className = "m-0 text-[11px] text-muted";
          date.textContent = post.dateLabel;
          link.appendChild(date);
        }
        const title = document.createElement("p");
        title.className = "mt-1 mb-0 text-sm font-semibold leading-6";
        title.textContent = post.title;
        link.appendChild(title);
        if (post.excerpt) {
          const excerpt = document.createElement("p");
          excerpt.className = "mt-1 mb-0 line-clamp-2 text-xs leading-5 text-muted";
          excerpt.textContent = post.excerpt;
          link.appendChild(excerpt);
        }
        article.appendChild(link);
        newsList.appendChild(article);
      });
    }

    async function loadNext(): Promise<void> {
      if (loading || done) {
        return;
      }

      loading = true;
      setStatus(page === 0 ? "در حال دریافت اخبار..." : "در حال بارگذاری بیشتر...");
      try {
        const res = await fetch(`/news?page=${page + 1}`, { headers: { Accept: "application/json" } });
        const payload = (await res.json()) as {
          ok?: boolean;
          page?: number;
          done?: boolean;
          posts?: Array<{ id: number; title: string; excerpt: string; dateLabel: string; url: string; image: string }>;
          message?: string;
        };
        if (!res.ok || !payload.ok) {
          throw new Error(payload.message || "اخبار دامون دریافت نشد.");
        }
        page = Number(payload.page) || page + 1;
        appendPosts(payload.posts || []);
        done = Boolean(payload.done) || !(payload.posts || []).length;
        if (!newsList.children.length) {
          setStatus("خبری برای نمایش نیست.");
        } else {
          setStatus(done ? "همه اخبار بارگذاری شد." : "");
          if (!done && newsSentinel.getBoundingClientRect().bottom <= newsPane.getBoundingClientRect().bottom + 80) {
            window.requestAnimationFrame(() => {
              void loadNext();
            });
          }
        }
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "اخبار دامون دریافت نشد.", true);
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

  function wireDidarSync(): void {
    const form = document.querySelector<HTMLFormElement>("[data-didar-sync]");
    const button = document.querySelector<HTMLButtonElement>("[data-didar-sync-button]");
    const panel = document.querySelector<HTMLElement>("[data-didar-sync-panel]");
    const fill = document.querySelector<HTMLElement>("[data-didar-sync-fill]");
    const status = document.querySelector<HTMLElement>("[data-didar-sync-status]");

    if (!form || !button) {
      return;
    }

    const action = form.getAttribute("action") || "/developer/customers/sync";
    const idleLabel = button.textContent || "سینک کردن";
    const syncButton = button;
    let timer = 0;

    function render(payload: DidarSyncStatus): void {
      const running = Boolean(payload.running);
      const total = Number(payload.total) || 0;
      const upserted = Number(payload.upserted) || 0;
      const percent = total > 0 ? Math.min(100, Math.round((upserted / total) * 100)) : running ? 8 : payload.done ? 100 : 0;

      syncButton.disabled = running || syncButton.hasAttribute("data-sync-locked");
      syncButton.textContent = running ? "در حال سینک..." : idleLabel;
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

    async function readStatus(): Promise<DidarSyncStatus> {
      const res = await fetch(`${action}/status`, { headers: { Accept: "application/json" } });
      return (await res.json()) as DidarSyncStatus;
    }

    function stopPoll(): void {
      if (timer) {
        window.clearInterval(timer);
        timer = 0;
      }
    }

    function startPoll(): void {
      if (timer) {
        return;
      }

      timer = window.setInterval(() => {
        void (async () => {
          try {
            const payload = await readStatus();
            render(payload);
            if (!payload.running && payload.done) {
              stopPoll();
              if (!payload.error) {
                window.setTimeout(() => {
                  window.location.reload();
                }, 700);
              }
            }
          } catch {
            stopPoll();
            render({ done: true, error: "وضعیت سینک دریافت نشد.", message: "وضعیت سینک دریافت نشد." });
          }
        })();
      }, 400);
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (syncButton.disabled) {
        return;
      }

      syncButton.disabled = true;
      render({ running: true, message: "شروع سینک...", upserted: 0, total: 0 });
      startPoll();

      void (async () => {
        try {
          const res = await fetch(action, {
            method: "POST",
            headers: { Accept: "application/json" },
          });
          const payload = (await res.json()) as DidarSyncStatus;
          render(payload);
          if (payload.running) {
            startPoll();
          } else if (payload.done && !payload.error) {
            stopPoll();
            window.setTimeout(() => {
              window.location.reload();
            }, 700);
          }
        } catch {
          stopPoll();
          render({ done: true, error: "شروع سینک انجام نشد.", message: "شروع سینک انجام نشد." });
          syncButton.disabled = false;
          syncButton.textContent = idleLabel;
        }
      })();
    });

    void readStatus()
      .then((payload) => {
        if (payload.running) {
          render(payload);
          startPoll();
        }
      })
      .catch(() => undefined);
  }

  openButton?.addEventListener("click", () => setDrawer(true));
  backdrop?.addEventListener("click", () => setDrawer(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setDrawer(false);
    }
  });

  wireDidarSync();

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
        item.classList.toggle("text-muted", !active);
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

  wirePurchaseForm();
  wireNewsFeed();
})();
