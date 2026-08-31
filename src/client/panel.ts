import { wireLiveMetrics } from "./live-metrics";
import { wirePurchaseForm } from "./purchase";
import { wireDealWorkspace } from "./deal-workspace";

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
        article.className = "overflow-hidden rounded-2xl bg-brand-soft ring-1 ring-brand/10";
        const link = document.createElement("a");
        link.className = "block p-3 text-inherit no-underline hover:bg-white/50";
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
          date.className = "m-0 text-[11px] font-semibold text-brand";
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

  function wireNotifications(): void {
    const badges = Array.from(document.querySelectorAll<HTMLElement>("[data-unread-badge]"));
    const list = document.querySelector<HTMLElement>("[data-notify-list]");
    const empty = document.querySelector<HTMLElement>("[data-notify-empty]");
    const toasts = document.querySelector<HTMLElement>("[data-notify-toasts]");
    const onPage = Boolean(document.querySelector("[data-notify-page]"));
    const audienceLabels: Record<string, string> = {
      all: "همه کاربران",
      customers: "مشتریان",
      members: "اعضا",
      developers: "توسعه‌دهندگان",
      experts: "کارشناسان",
    };

    interface LiveNotification {
      id: string;
      title: string;
      body: string;
      audience: string;
      kind: string;
      createdByName: string;
      createdAt: string;
      read: boolean;
    }

    function faCount(value: number): string {
      if (value > 99) {
        return "۹۹+";
      }
      return value.toLocaleString("fa-IR");
    }

    function setUnread(count: number): void {
      const label = faCount(count);
      badges.forEach((badge) => {
        badge.textContent = label;
        badge.classList.toggle("hidden", count <= 0);
      });
    }

    function formatTime(iso: string): string {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) {
        return "";
      }
      return date.toLocaleString("fa-IR");
    }

    function upsertItem(item: LiveNotification, prepend: boolean): void {
      if (!list) {
        return;
      }

      let row = list.querySelector<HTMLElement>(`[data-notify-item][data-id="${CSS.escape(item.id)}"]`);
      if (!row) {
        row = document.createElement("article");
        row.className = "cursor-pointer rounded-2xl px-4 py-4";
        row.dataset.notifyItem = "";
        row.dataset.id = item.id;
        if (prepend) {
          list.prepend(row);
        } else {
          list.appendChild(row);
        }
      }

      row.dataset.read = item.read ? "1" : "0";
      row.dataset.kind = item.kind;
      row.dataset.audience = item.audience;
      row.dataset.createdBy = item.createdByName;
      row.classList.toggle("bg-paper", item.read);
      row.classList.toggle("bg-brand-soft", !item.read);
      row.classList.toggle("ring-1", !item.read);
      row.classList.toggle("ring-brand/15", !item.read);

      const meta = [item.createdByName, audienceLabels[item.audience] || item.audience, formatTime(item.createdAt)]
        .filter(Boolean)
        .join(" · ");

      row.replaceChildren();
      const top = document.createElement("div");
      top.className = "flex items-start justify-between gap-3";
      const copy = document.createElement("div");
      copy.className = "min-w-0";
      const title = document.createElement("p");
      title.className = "m-0 text-sm font-bold";
      title.textContent = item.title;
      const body = document.createElement("p");
      body.className = "mt-1 mb-0 text-sm leading-6 text-ink/80";
      body.textContent = item.body;
      copy.append(title, body);
      top.appendChild(copy);
      if (!item.read) {
        const fresh = document.createElement("span");
        fresh.className = "mt-1 shrink-0 rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white";
        fresh.dataset.notifyNew = "";
        fresh.textContent = "جدید";
        top.appendChild(fresh);
      }
      const footer = document.createElement("p");
      footer.className = "mt-2 mb-0 text-[11px] text-muted";
      footer.textContent = meta;
      row.append(top, footer);
      empty?.classList.toggle("hidden", list.children.length > 0);
    }

    function showToast(item: LiveNotification): void {
      if (!toasts || onPage) {
        return;
      }

      const toast = document.createElement("a");
      toast.className =
        "pointer-events-auto block rounded-2xl bg-brand px-4 py-3 text-white no-underline shadow-lg ring-1 ring-white/10";
      toast.href = "/notifications";
      const title = document.createElement("p");
      title.className = "m-0 text-sm font-bold";
      title.textContent = item.title;
      const body = document.createElement("p");
      body.className = "mt-1 mb-0 text-xs leading-5 text-white/80";
      body.textContent = item.body;
      toast.append(title, body);
      toasts.appendChild(toast);
      window.setTimeout(() => {
        toast.remove();
      }, 6000);
    }

    async function markRead(id: string): Promise<void> {
      const row = list?.querySelector<HTMLElement>(`[data-notify-item][data-id="${CSS.escape(id)}"]`);
      if (row?.dataset.read === "1") {
        return;
      }

      try {
        const res = await fetch(`/notifications/${encodeURIComponent(id)}/read`, {
          method: "POST",
          headers: { Accept: "application/json" },
        });
        const payload = (await res.json()) as { ok?: boolean; notification?: LiveNotification; unreadCount?: number };
        if (res.ok && payload.notification) {
          upsertItem({ ...payload.notification, read: true }, false);
          if (typeof payload.unreadCount === "number") {
            setUnread(payload.unreadCount);
          }
        }
      } catch {
        return;
      }
    }

    list?.addEventListener("click", (event) => {
      const row = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-notify-item]");
      const id = row?.dataset.id;
      if (!id) {
        return;
      }
      void markRead(id);
    });

    document.querySelector("[data-notify-read-all]")?.addEventListener("submit", (event) => {
      event.preventDefault();
      void (async () => {
        try {
          const res = await fetch("/notifications/read-all", {
            method: "POST",
            headers: { Accept: "application/json" },
          });
          if (!res.ok) {
            return;
          }
          setUnread(0);
          list?.querySelectorAll<HTMLElement>("[data-notify-item]").forEach((row) => {
            const id = row.dataset.id;
            if (!id) {
              return;
            }
            upsertItem(
              {
                id,
                title: row.querySelector("p.font-bold")?.textContent || "",
                body: row.querySelector("p.leading-6")?.textContent || "",
                audience: row.dataset.audience || "all",
                kind: row.dataset.kind || "announcement",
                createdByName: row.dataset.createdBy || "",
                createdAt: "",
                read: true,
              },
              false
            );
          });
        } catch {
          return;
        }
      })();
    });

    let timer = 0;
    let tries = 0;

    function connect(): void {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws/notifications`);

      socket.addEventListener("open", () => {
        tries = 0;
      });

      socket.addEventListener("message", (event) => {
        let payload: {
          type?: string;
          unreadCount?: number;
          notification?: LiveNotification;
          items?: LiveNotification[];
          point?: { t: number; online: number; requests: number; errors: number; orders: number };
          history?: Array<{ t: number; online: number; requests: number; errors: number; orders: number }>;
        };
        try {
          payload = JSON.parse(String(event.data)) as typeof payload;
        } catch {
          return;
        }

        if (typeof payload.unreadCount === "number") {
          setUnread(payload.unreadCount);
        }

        if (payload.type === "hello" && Array.isArray(payload.items) && list && !list.children.length) {
          payload.items.forEach((item) => upsertItem(item, false));
        }

        if (payload.type === "notification" && payload.notification) {
          upsertItem(payload.notification, true);
          showToast(payload.notification);
        }

        if (payload.type === "live-metrics") {
          document.dispatchEvent(
            new CustomEvent("damoon-live-metrics", {
              detail: { point: payload.point, history: payload.history },
            })
          );
        }
      });

      socket.addEventListener("close", (event) => {
        if (event.code === 4401) {
          return;
        }
        tries += 1;
        const wait = Math.min(15000, 800 * tries);
        timer = window.setTimeout(connect, wait);
      });
    }

    window.addEventListener("beforeunload", () => {
      if (timer) {
        window.clearTimeout(timer);
      }
    });

    connect();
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
        item.classList.toggle("bg-brand", active);
        item.classList.toggle("text-white", active);
        item.classList.toggle("shadow-sm", active);
        item.classList.toggle("font-semibold", active);
        item.classList.toggle("text-brand/70", !active);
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
  wireDealWorkspace();
  wireNewsFeed();
  wireNotifications();
  wireLiveMetrics();
})();
