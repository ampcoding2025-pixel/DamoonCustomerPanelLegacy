import { WireLiveMetrics } from "./live-metrics";
import { WirePurchaseForm, WirePurchaseReview } from "./purchase";
import { WireDealWorkspace } from "./deal-workspace";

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

  interface BaleMessageItem {
    id: string;
    direction: "in" | "out";
    chatId: string;
    chatTitle: string;
    senderName: string;
    senderPhone?: string;
    senderLabel?: string;
    text: string;
    status?: string;
    error?: string;
    createdAt: string | Date;
  }

  interface BaleUserItem {
    id: string;
    baleUserId: string;
    chatId: string;
    username: string;
    displayName: string;
    phoneNumber: string;
    onboardingStep: string;
    onboardingLabel: string;
    messageCount: number;
    lastMessageAt: string | Date | null;
  }

  interface BaleApiResponse {
    ok: boolean;
    message?: string;
    item?: BaleMessageItem | null;
    messages?: BaleMessageItem[];
    users?: BaleUserItem[];
    total?: number;
    page?: number;
    limit?: number;
    pageCount?: number;
    count?: number;
  }

  interface BaleHistoryFilters {
    direction: string;
    status: string;
    chatId: string;
    q: string;
    hideCommands: boolean;
    page: number;
    limit: number;
  }

  interface BaleUsersFilters {
    q: string;
    phone: string;
    chatId: string;
    step: string;
    page: number;
    limit: number;
  }

  function WireNewsFeed(): void {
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

  function WireNotifications(): void {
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

    if (document.documentElement.dataset.websocketEnabled === "1") {
      connect();
    }
  }

  function WireDidarSync(): void {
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

  function WireBaleMessenger(): void {
    const pageRoot = document.querySelector("[data-bale-page]");
    if (!pageRoot) {
      return;
    }

    const sendForm = document.querySelector<HTMLFormElement>("[data-bale-send-form]");
    const syncForm = document.querySelector<HTMLFormElement>("[data-bale-sync-form]");
    const filterForm = document.querySelector<HTMLFormElement>("[data-bale-filter-form]");
    const filterReset = document.querySelector<HTMLButtonElement>("[data-bale-filter-reset]");
    const sendButton = document.querySelector<HTMLButtonElement>("[data-bale-send-button]");
    const syncButton = document.querySelector<HTMLButtonElement>("[data-bale-sync-button]");
    const filterButton = document.querySelector<HTMLButtonElement>("[data-bale-filter-button]");
    const list = document.querySelector<HTMLElement>("[data-bale-list]");
    const empty = document.querySelector<HTMLElement>("[data-bale-empty]");
    const feedback = document.querySelector<HTMLElement>("[data-bale-feedback]");
    const summary = document.querySelector<HTMLElement>("[data-bale-summary]");
    const pagination = document.querySelector<HTMLElement>("[data-bale-pagination]");
    const pagePrev = document.querySelector<HTMLButtonElement>("[data-bale-page-prev]");
    const pageNext = document.querySelector<HTMLButtonElement>("[data-bale-page-next]");
    const pageLabel = document.querySelector<HTMLElement>("[data-bale-page-label]");
    const textInput = document.querySelector<HTMLTextAreaElement>("#bale-text");
    const usersFilterForm = document.querySelector<HTMLFormElement>("[data-bale-users-filter-form]");
    const usersFilterReset = document.querySelector<HTMLButtonElement>("[data-bale-users-filter-reset]");
    const usersFilterButton = document.querySelector<HTMLButtonElement>("[data-bale-users-filter-button]");
    const usersList = document.querySelector<HTMLElement>("[data-bale-users-list]");
    const usersEmpty = document.querySelector<HTMLElement>("[data-bale-users-empty]");
    const usersSummary = document.querySelector<HTMLElement>("[data-bale-users-summary]");
    const usersPagination = document.querySelector<HTMLElement>("[data-bale-users-pagination]");
    const usersPagePrev = document.querySelector<HTMLButtonElement>("[data-bale-users-page-prev]");
    const usersPageNext = document.querySelector<HTMLButtonElement>("[data-bale-users-page-next]");
    const usersPageLabel = document.querySelector<HTMLElement>("[data-bale-users-page-label]");
    const hideCommandsInput = document.querySelector<HTMLInputElement>("[data-bale-hide-commands]");
    const HIDE_COMMANDS_KEY = "damoon-bale-hide-commands";

    const state: BaleHistoryFilters = {
      direction: filterForm?.querySelector<HTMLSelectElement>('[name="direction"]')?.value || "",
      status: filterForm?.querySelector<HTMLSelectElement>('[name="status"]')?.value || "",
      chatId: filterForm?.querySelector<HTMLInputElement>('[name="chatId"]')?.value.trim() || "",
      q: filterForm?.querySelector<HTMLInputElement>('[name="q"]')?.value.trim() || "",
      hideCommands: hideCommandsInput?.checked ?? true,
      page: 1,
      limit: 10,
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

    const usersState: BaleUsersFilters = {
      q: usersFilterForm?.querySelector<HTMLInputElement>('[name="q"]')?.value.trim() || "",
      phone: usersFilterForm?.querySelector<HTMLInputElement>('[name="phone"]')?.value.trim() || "",
      chatId: usersFilterForm?.querySelector<HTMLInputElement>('[name="chatId"]')?.value.trim() || "",
      step: usersFilterForm?.querySelector<HTMLSelectElement>('[name="step"]')?.value || "",
      page: Math.max(1, Number(initialParams.get("usersPage")) || 1),
      limit: Math.min(50, Math.max(5, Number(initialParams.get("usersLimit")) || 10)),
    };

    function readFiltersFromForm(): BaleHistoryFilters {
      return {
        direction: filterForm?.querySelector<HTMLSelectElement>('[name="direction"]')?.value || "",
        status: filterForm?.querySelector<HTMLSelectElement>('[name="status"]')?.value || "",
        chatId: filterForm?.querySelector<HTMLInputElement>('[name="chatId"]')?.value.trim() || "",
        q: filterForm?.querySelector<HTMLInputElement>('[name="q"]')?.value.trim() || "",
        hideCommands: hideCommandsInput?.checked ?? true,
        page: state.page,
        limit: state.limit,
      };
    }

    function showFeedback(ok: boolean, message: string): void {
      if (!feedback || !message) {
        return;
      }
      feedback.textContent = message;
      feedback.classList.remove("hidden", "bg-red-50", "text-red-700", "bg-emerald-50", "text-emerald-800");
      feedback.classList.add(ok ? "bg-emerald-50" : "bg-red-50", ok ? "text-emerald-800" : "text-red-700");
    }

    function formatTime(value: string | Date): string {
      const date = value instanceof Date ? value : new Date(value);
      return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("fa-IR");
    }

    function formatCount(value: number): string {
      return Math.max(0, Number(value) || 0).toLocaleString("fa-IR");
    }

    function buildItem(item: BaleMessageItem): HTMLElement {
      const row = document.createElement("article");
      const outgoing = item.direction === "out";
      row.className = outgoing
        ? "rounded-2xl bg-brand-soft px-4 py-4 ring-1 ring-brand/25"
        : "rounded-2xl bg-emerald-50 px-4 py-4 ring-1 ring-emerald-200/80";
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
      title.textContent = outgoing
        ? `ارسال به ${item.chatTitle || item.chatId}`
        : `دریافت از ${item.senderLabel || item.senderName || item.chatTitle || item.chatId}`;

      const text = document.createElement("p");
      text.className = "mt-1 mb-0 text-sm leading-6 text-ink/80";
      text.dataset.baleText = "";
      text.textContent = item.text;

      body.append(title, text);

      const badge = document.createElement("span");
      badge.className = outgoing
        ? "shrink-0 rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold text-white"
        : "shrink-0 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white";
      badge.dataset.baleBadge = "";
      badge.textContent = outgoing ? "ارسالی" : "دریافتی";

      top.append(body, badge);

      const meta = document.createElement("p");
      meta.className = "mt-2 mb-0 text-[11px] text-muted";
      meta.dataset.baleMeta = "";

      if (outgoing && item.status === "failed") {
        const error = document.createElement("span");
        error.className = "font-semibold text-red-600";
        error.dataset.baleError = "";
        error.textContent = item.error || "ارسال ناموفق";
        meta.append(error, document.createTextNode(" · "));
      }

      const chat = document.createElement("span");
      chat.dir = "ltr";
      chat.textContent = `chat_id: ${item.chatId}`;
      meta.append(chat, document.createTextNode(" · "));

      const time = document.createElement("time");
      time.dateTime = String(item.createdAt || "");
      time.textContent = formatTime(item.createdAt);
      meta.append(time);

      row.append(top, meta);
      return row;
    }

    function buildUserItem(user: BaleUserItem): HTMLElement {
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

      const metaLine = document.createElement("p");
      metaLine.className = "mt-1 mb-0 text-sm leading-6 text-ink/80";
      metaLine.dataset.baleUserMeta = "";
      const phonePart = user.phoneNumber || "شماره ثبت نشده";
      const usernamePart = user.username
        ? ` · ${user.username.startsWith("@") ? user.username : `@${user.username}`}`
        : "";
      metaLine.innerHTML = `<span dir="ltr">${phonePart}</span>${usernamePart}`;

      body.append(name, metaLine);

      const badge = document.createElement("span");
      badge.className =
        user.onboardingStep === "done"
          ? "shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800"
          : "shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800";
      badge.dataset.baleUserStep = "";
      badge.textContent = user.onboardingLabel || user.onboardingStep;

      top.append(body, badge);

      const foot = document.createElement("p");
      foot.className = "mt-2 mb-0 text-[11px] text-muted";
      foot.dataset.baleUserFoot = "";
      const lastMessage = user.lastMessageAt ? ` · آخرین پیام ${formatTime(user.lastMessageAt)}` : "";
      foot.innerHTML = `<span dir="ltr">user_id: ${user.baleUserId}</span> · <span dir="ltr">chat_id: ${user.chatId}</span> · ${formatCount(user.messageCount)} پیام${lastMessage}`;

      row.append(top, foot);
      return row;
    }

    function renderUsers(payload: BaleApiResponse): void {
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
        usersSummary.innerHTML =
          total > 0
            ? `<span>نمایش ${formatCount(fromItem)} تا ${formatCount(toItem)} از ${formatCount(total)} کاربر</span><span>صفحه ${formatCount(page)} از ${formatCount(pageCount)}</span>`
            : `<span>کاربری ثبت نشده است</span><span>صفحه ${formatCount(page)} از ${formatCount(pageCount)}</span>`;
      }

      usersPagination?.classList.toggle("hidden", pageCount <= 1);
      if (usersPageLabel) {
        usersPageLabel.textContent = `صفحه ${formatCount(page)} از ${formatCount(pageCount)}`;
      }
      if (usersPagePrev) {
        usersPagePrev.disabled = page <= 1;
      }
      if (usersPageNext) {
        usersPageNext.disabled = page >= pageCount;
      }
    }

    function readUsersFiltersFromForm(): BaleUsersFilters {
      return {
        q: usersFilterForm?.querySelector<HTMLInputElement>('[name="q"]')?.value.trim() || "",
        phone: usersFilterForm?.querySelector<HTMLInputElement>('[name="phone"]')?.value.trim() || "",
        chatId: usersFilterForm?.querySelector<HTMLInputElement>('[name="chatId"]')?.value.trim() || "",
        step: usersFilterForm?.querySelector<HTMLSelectElement>('[name="step"]')?.value || "",
        page: usersState.page,
        limit: usersState.limit,
      };
    }

    function usersQuery(filters: BaleUsersFilters): string {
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

    async function loadUsers(next: Partial<BaleUsersFilters> = {}): Promise<void> {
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
        const payload = (await res.json()) as BaleApiResponse;
        if (!res.ok || !payload.ok) {
          throw new Error(payload.message || "دریافت کاربران انجام نشد.");
        }
        renderUsers(payload);
      } catch (err) {
        showFeedback(false, err instanceof Error ? err.message : "دریافت کاربران انجام نشد.");
      } finally {
        if (usersFilterButton) {
          usersFilterButton.disabled = false;
        }
      }
    }

    function renderHistory(payload: BaleApiResponse): void {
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
        summary.innerHTML =
          total > 0
            ? `<span>نمایش ${formatCount(fromItem)} تا ${formatCount(toItem)} از ${formatCount(total)} پیام</span><span>صفحه ${formatCount(page)} از ${formatCount(pageCount)}</span>`
            : `<span>پیامی با این فیلتر یافت نشد</span><span>صفحه ${formatCount(page)} از ${formatCount(pageCount)}</span>`;
      }

      pagination?.classList.toggle("hidden", pageCount <= 1);
      if (pageLabel) {
        pageLabel.textContent = `صفحه ${formatCount(page)} از ${formatCount(pageCount)}`;
      }
      if (pagePrev) {
        pagePrev.disabled = page <= 1;
      }
      if (pageNext) {
        pageNext.disabled = page >= pageCount;
      }
    }

    function historyQuery(filters: BaleHistoryFilters): string {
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

    async function loadHistory(next: Partial<BaleHistoryFilters> = {}): Promise<void> {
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
        const payload = (await res.json()) as BaleApiResponse;
        if (!res.ok || !payload.ok) {
          throw new Error(payload.message || "دریافت سوابق انجام نشد.");
        }
        renderHistory(payload);
        const nextUrl = query ? `/developer/bale-messenger?${query}` : "/developer/bale-messenger";
        window.history.replaceState(null, "", nextUrl);
      } catch (err) {
        showFeedback(false, err instanceof Error ? err.message : "دریافت سوابق انجام نشد.");
      } finally {
        if (filterButton) {
          filterButton.disabled = false;
        }
      }
    }

    function encodeFormBody(form: HTMLFormElement): URLSearchParams {
      const params = new URLSearchParams();
      for (const [key, value] of new FormData(form).entries()) {
        if (typeof value === "string") {
          params.append(key, value);
        }
      }
      return params;
    }

    async function postForm(form: HTMLFormElement): Promise<BaleApiResponse> {
      const res = await fetch(form.action, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: encodeFormBody(form),
      });
      return (await res.json()) as BaleApiResponse;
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
      filterForm.querySelector<HTMLInputElement>('[name="q"]')!.value = "";
      filterForm.querySelector<HTMLInputElement>('[name="chatId"]')!.value = "";
      filterForm.querySelector<HTMLSelectElement>('[name="direction"]')!.value = "";
      filterForm.querySelector<HTMLSelectElement>('[name="status"]')!.value = "";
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
      usersFilterForm.querySelector<HTMLInputElement>('[name="q"]')!.value = "";
      usersFilterForm.querySelector<HTMLInputElement>('[name="phone"]')!.value = "";
      usersFilterForm.querySelector<HTMLInputElement>('[name="chatId"]')!.value = "";
      usersFilterForm.querySelector<HTMLSelectElement>('[name="step"]')!.value = "";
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

      const idleLabel = sendButton?.textContent || "ارسال در بله";
      if (sendButton) {
        sendButton.disabled = true;
        sendButton.textContent = "در حال ارسال...";
      }

      void (async () => {
        try {
          const payload = await postForm(sendForm);
          showFeedback(Boolean(payload.ok), payload.message || (payload.ok ? "پیام ارسال شد." : "ارسال انجام نشد."));
          if (payload.ok) {
            if (textInput) {
              textInput.value = "";
            }
            void loadHistory({ page: 1 });
          }
        } catch {
          showFeedback(false, "ارسال پیام انجام نشد.");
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

      const idleLabel = syncButton?.textContent || "همگام‌سازی کاربران";
      if (syncButton) {
        syncButton.disabled = true;
        syncButton.textContent = "در حال همگام‌سازی...";
      }

      void (async () => {
        try {
          const payload = await postForm(syncForm);
          showFeedback(Boolean(payload.ok), payload.message || (payload.ok ? "بروزرسانی انجام شد." : "بروزرسانی انجام نشد."));
          if (payload.ok) {
            void loadHistory({ page: 1 });
            void loadUsers({ page: 1 });
          }
        } catch {
          showFeedback(false, "همگام‌سازی کاربران انجام نشد.");
        } finally {
          if (syncButton) {
            syncButton.disabled = false;
            syncButton.textContent = idleLabel;
          }
        }
      })();
    });

    const supportForm = document.querySelector<HTMLFormElement>("[data-bale-support-form]");
    const supportSave = document.querySelector<HTMLButtonElement>("[data-bale-support-save]");
    const supportClear = document.querySelector<HTMLButtonElement>("[data-bale-support-clear]");
    const supportInput = document.querySelector<HTMLInputElement>("#bale-support-chat-id");
    const webhookForm = document.querySelector<HTMLFormElement>("[data-bale-webhook-form]");
    const webhookButton = document.querySelector<HTMLButtonElement>("[data-bale-webhook-button]");

    supportForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const submitter = (event as SubmitEvent).submitter as HTMLButtonElement | null;
      const isClear = submitter?.name === "clear";
      const idleSaveLabel = supportSave?.textContent || "ذخیره";
      if (supportSave) {
        supportSave.disabled = true;
        supportSave.textContent = "در حال ذخیره...";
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
              "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            },
            body,
          });
          const payload = (await res.json()) as { ok?: boolean; message?: string; supportChatId?: string };
          showFeedback(Boolean(payload.ok), payload.message || (payload.ok ? "ذخیره شد." : "ذخیره انجام نشد."));
          if (payload.ok && supportInput) {
            supportInput.value = String(payload.supportChatId || "");
            window.location.reload();
          }
        } catch {
          showFeedback(false, "ذخیره آیدی پشتیبانی انجام نشد.");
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
      const idleLabel = webhookButton?.textContent || "ثبت مجدد Webhook";
      if (webhookButton) {
        webhookButton.disabled = true;
        webhookButton.textContent = "در حال ثبت...";
      }

      void (async () => {
        try {
          const payload = await postForm(webhookForm);
          showFeedback(Boolean(payload.ok), payload.message || (payload.ok ? "Webhook ثبت شد." : "ثبت webhook انجام نشد."));
          if (payload.ok) {
            window.location.reload();
          }
        } catch {
          showFeedback(false, "ثبت webhook انجام نشد.");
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
  WireBaleMessenger();

  function WireWebhookLogs(): void {
    const pageRoot = document.querySelector("[data-webhook-logs-page]");
    if (!pageRoot) {
      return;
    }

    const feedback = pageRoot.querySelector<HTMLElement>("[data-webhook-copy-feedback]");
    let feedbackTimer = 0;

    function showFeedback(message: string, ok = true): void {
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

    async function copyText(text: string): Promise<boolean> {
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
      const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-webhook-log-copy]");
      if (!button || button.disabled) {
        return;
      }

      const id = String(button.getAttribute("data-webhook-log-copy") || "").trim();
      if (!id) {
        return;
      }

      const idleLabel = button.textContent || "کپی لاگ";
      button.disabled = true;
      button.textContent = "در حال کپی...";

      void (async () => {
        try {
          const res = await fetch(`/developer/webhook-logs/${encodeURIComponent(id)}`, {
            headers: { Accept: "application/json" },
          });
          const payload = (await res.json()) as { ok?: boolean; copyText?: string; message?: string };
          if (!res.ok || !payload.ok || !payload.copyText) {
            throw new Error(payload.message || "دریافت لاگ انجام نشد.");
          }
          const copied = await copyText(payload.copyText);
          if (!copied) {
            throw new Error("کپی در کلیپ‌بورد انجام نشد.");
          }
          showFeedback("لاگ کپی شد — می‌توانید در چت بچسبانید.", true);
        } catch (err) {
          showFeedback(err instanceof Error ? err.message : "کپی لاگ انجام نشد.", false);
        } finally {
          button.disabled = false;
          button.textContent = idleLabel;
        }
      })();
    });
  }

  WireWebhookLogs();

  function WireDeveloperDocs(): void {
    const pageRoot = document.querySelector("[data-developer-docs]");
    if (!pageRoot) {
      return;
    }

    const feedback = pageRoot.querySelector<HTMLElement>("[data-docs-copy-feedback]");
    let feedbackTimer = 0;

    pageRoot.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-docs-copy]");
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
            feedback.textContent = "کپی شد.";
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
            feedback.textContent = "کپی انجام نشد.";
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

  WirePurchaseForm();
  WirePurchaseReview();
  WireDealWorkspace();
  WireNewsFeed();
  WireNotifications();
  if (document.documentElement.dataset.websocketEnabled === "1") {
    WireLiveMetrics();
  }
})();
