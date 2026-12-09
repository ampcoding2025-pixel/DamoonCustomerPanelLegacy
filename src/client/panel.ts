import { WirePurchaseForm, WirePurchaseHistory, WirePurchaseReview } from "./purchase";
import { WirePanelCart } from "./cart";
import { WireCatalogPage } from "./catalog";
import { WireDealWorkspace } from "./deal-workspace";
import { WireProductSearch } from "./product-search";
import { WireRequestForm } from "./request-form";

(function () {
  const drawer = document.querySelector("[data-panel-drawer]");
  const backdrop = document.querySelector("[data-panel-backdrop]");
  const openButton = document.querySelector("[data-panel-open]");
  const searchInput = document.querySelector<HTMLInputElement>("[data-panel-search]");
  const emptyState = document.querySelector("[data-nav-empty]");
  const navItems = Array.from(document.querySelectorAll<HTMLElement>("[data-nav-item]"));
  const tabButtons = Array.from(document.querySelectorAll<HTMLElement>("[data-panel-tab]"));
  const pinButton = document.querySelector<HTMLButtonElement>("[data-panel-pin]");
  const welcome = document.querySelector("[data-welcome]");
  const DRAWER_PIN_KEY = "damoon.panel.drawer-pinned";

  function applyDrawerPinned(pinned: boolean): void {
    document.documentElement.classList.toggle("panel-nav-pinned", pinned);
    pinButton?.setAttribute("aria-pressed", pinned ? "true" : "false");
    pinButton?.classList.toggle("bg-white", pinned);
    pinButton?.classList.toggle("text-brand", pinned);
    pinButton?.classList.toggle("shadow-sm", pinned);
    pinButton?.classList.toggle("text-white/70", !pinned);
    pinButton?.setAttribute("title", pinned ? "بستن منوی ثابت" : "باز نگه داشتن منو");
    pinButton?.setAttribute("aria-label", pinned ? "بستن منوی ثابت" : "باز نگه داشتن منو");
  }

  applyDrawerPinned(window.localStorage.getItem(DRAWER_PIN_KEY) === "1");
  pinButton?.addEventListener("click", () => {
    const next = !document.documentElement.classList.contains("panel-nav-pinned");
    window.localStorage.setItem(DRAWER_PIN_KEY, next ? "1" : "0");
    applyDrawerPinned(next);
    // Blur so unpin collapses immediately (hover alone keeps overlay expand).
    pinButton.blur();
  });

  function debugEnabled(section: string): boolean {
    if (document.body.getAttribute("data-debug-master") !== "1") {
      return false;
    }
    return document.body.getAttribute(`data-debug-${section}`) === "1";
  }

  function setDrawer(open: boolean): void {
    document.body.classList.toggle("panel-nav-open", open);
  }

  interface DidarSyncStatus {
    ok?: boolean;
    running?: boolean;
    upserted?: number;
    total?: number;
    from?: number;
    nextFrom?: number;
    pageSize?: number;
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
    if (!debugEnabled("news")) {
      return;
    }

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

    async function loadNext(): Promise<void> {
      if (loading || done) {
        return;
      }

      loading = true;
      setStatus(page === 0 ? "در حال دریافت اخبار…" : "در حال بارگذاری بیشتر…");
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
          setStatus("خبری برای نمایش وجود ندارد.");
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
    const idleLabel = button.textContent || "همگام‌سازی";
    const syncButton = button;

    function render(payload: DidarSyncStatus): void {
      const running = Boolean(payload.running);
      const total = Number(payload.total) || 0;
      const upserted = Number(payload.upserted) || 0;
      const percent = total > 0 ? Math.min(100, Math.round((upserted / total) * 100)) : running ? 8 : payload.done ? 100 : 0;

      syncButton.disabled = running || syncButton.hasAttribute("data-sync-locked");
      syncButton.textContent = running ? "در حال همگام‌سازی…" : idleLabel;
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
      render({ running: true, message: "شروع همگام‌سازی…", upserted: 0, total: 0, from: 0 });

      void (async () => {
        let from = 0;
        let last: DidarSyncStatus = { running: true, upserted: 0, total: 0, from: 0 };
        while (true) {
          try {
            const res = await fetch(action, {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ from }),
            });
            const payload = (await res.json()) as DidarSyncStatus;
            last = { ...last, ...payload, from };
            render({ ...payload, running: payload.done ? false : true });
            if (payload.error || !res.ok) {
              throw new Error(payload.error || payload.message || "همگام‌سازی انجام نشد.");
            }
            if (payload.done) {
              window.setTimeout(() => {
                window.location.reload();
              }, 700);
              return;
            }
            const next = Number(payload.nextFrom);
            if (!Number.isFinite(next) || next <= from) {
              throw new Error("ادامه همگام‌سازی از دیدار دریافت نشد.");
            }
            from = next;
          } catch (err) {
            const message = err instanceof Error ? err.message : "همگام‌سازی انجام نشد.";
            render({
              ...last,
              running: true,
              error: "",
              done: false,
              message: `${message} یک دقیقه وقفه، ادامه از ردیف ${from.toLocaleString("fa-IR")}…`,
            });
            await new Promise((resolve) => window.setTimeout(resolve, 60_000));
          }
        }
      })();
    });
  }

  function WireDeveloperLive(): void {
    if (!debugEnabled("developer")) {
      return;
    }

    const stats = Array.from(document.querySelectorAll<HTMLElement>("[data-live-stat]"));
    const canvas = document.querySelector<HTMLCanvasElement>("[data-live-metrics-canvas]");
    if (!stats.length && !canvas) {
      return;
    }

    const history: number[] = [];
    const maxPoints = 24;

    function drawChart(total: number): void {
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
        const y = height - (value / max) * (height - 12) - 6;
        if (index === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();
    }

    async function refresh(): Promise<void> {
      try {
        const res = await fetch("/developer/live-stats", { headers: { Accept: "application/json" } });
        const payload = (await res.json()) as {
          ok?: boolean;
          stats?: Record<string, number>;
        };
        if (!res.ok || !payload.ok || !payload.stats) {
          return;
        }

        for (const [key, value] of Object.entries(payload.stats)) {
          const node = document.querySelector<HTMLElement>(`[data-live-stat="${key}"]`);
          if (node) {
            node.textContent = Number(value || 0).toLocaleString("fa-IR");
          }
        }

        drawChart(Number(payload.stats.members) || 0);
      } catch {
        /* ignore polling errors */
      }
    }

    void refresh();
    window.setInterval(() => {
      void refresh();
    }, 10000);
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
          throw new Error(payload.message || "دریافت اطلاعات انجام نشد. لطفاً دوباره تلاش کنید.");
        }
        renderHistory(payload);
        const nextUrl = query ? `/developer/bale-messenger?${query}` : "/developer/bale-messenger";
        window.history.replaceState(null, "", nextUrl);
      } catch (err) {
        showFeedback(false, err instanceof Error ? err.message : "دریافت اطلاعات انجام نشد. لطفاً دوباره تلاش کنید.");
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
        sendButton.textContent = "در حال ارسال…";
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
        syncButton.textContent = "در حال همگام‌سازی…";
      }

      void (async () => {
        try {
          const payload = await postForm(syncForm);
          showFeedback(Boolean(payload.ok), payload.message || (payload.ok ? "به‌روزرسانی انجام شد." : "به‌روزرسانی انجام نشد."));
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
        supportSave.textContent = "در حال ذخیره…";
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
          showFeedback(false, "ذخیره شناسه پشتیبانی انجام نشد.");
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
        webhookButton.textContent = "در حال ثبت…";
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

  function WireAutoSync(): void {
    const root = document.querySelector<HTMLElement>("[data-auto-sync]");
    const button = root?.querySelector<HTMLButtonElement>("[data-auto-sync-button]");
    const panel = root?.querySelector<HTMLElement>("[data-auto-sync-panel]");
    const fill = root?.querySelector<HTMLElement>("[data-auto-sync-fill]");
    const status = root?.querySelector<HTMLElement>("[data-auto-sync-status]");
    const steps = root ? Array.from(root.querySelectorAll<HTMLElement>("[data-auto-sync-step]")) : [];
    if (!root || !button || !steps.length) {
      return;
    }

    interface AutoSyncPayload {
      ok?: boolean;
      step?: string;
      stepIndex?: number;
      stepCount?: number;
      nextFrom?: number;
      upserted?: number;
      total?: number;
      message?: string;
      error?: string;
      stepDone?: boolean;
      skipped?: boolean;
      done?: boolean;
      retry?: boolean;
    }

    function mark(stepId: string, label: string): void {
      for (const item of steps) {
        const statusNode = item.querySelector<HTMLElement>("[data-auto-sync-step-status]");
        const id = item.getAttribute("data-auto-sync-step") || "";
        const current = id === stepId;
        item.classList.toggle("bg-white", current);
        item.classList.toggle("shadow-sm", current);
        if (!statusNode) {
          continue;
        }
        if (current) {
          statusNode.textContent = label;
        } else if (statusNode.textContent === "در انتظار" || statusNode.textContent === "در حال انجام") {
          statusNode.textContent = "در انتظار";
        }
      }
    }

    function setStepResult(stepId: string, label: string): void {
      const item = steps.find((node) => node.getAttribute("data-auto-sync-step") === stepId);
      const statusNode = item?.querySelector<HTMLElement>("[data-auto-sync-step-status]");
      if (statusNode) {
        statusNode.textContent = label;
      }
    }

    button.addEventListener("click", () => {
      if (button.disabled) {
        return;
      }
      button.disabled = true;
      button.textContent = "در حال همگام‌سازی…";
      panel?.classList.remove("hidden");
      for (const item of steps) {
        const statusNode = item.querySelector<HTMLElement>("[data-auto-sync-step-status]");
        if (statusNode) {
          statusNode.textContent = "در انتظار";
        }
      }

      void (async () => {
        let step = steps[0].getAttribute("data-auto-sync-step") || "users";
        let from = 0;
        let carried = 0;
        while (true) {
          mark(step, "در حال انجام");
          try {
            const res = await fetch("/developer/sync/auto", {
              method: "POST",
              headers: { Accept: "application/json", "Content-Type": "application/json" },
              body: JSON.stringify({ step, from, upserted: carried }),
            });
            const payload = (await res.json()) as AutoSyncPayload;
            const message = payload.error || payload.message || "";
            if (status) {
              status.textContent = message;
              status.classList.toggle("text-red-600", Boolean(payload.error));
              status.classList.toggle("text-muted", !payload.error);
            }
            const index = Number(payload.stepIndex) || 0;
            const count = Number(payload.stepCount) || steps.length;
            const total = Number(payload.total) || 0;
            const saved = Number(payload.upserted) || 0;
            const within = payload.stepDone ? 1 : total > 0 ? Math.min(1, saved / total) : 0.08;
            if (fill) {
              fill.style.width = `${Math.min(100, Math.round(((index + within) / count) * 100))}%`;
            }
            if (!res.ok || payload.retry) {
              mark(step, "وقفه");
              await new Promise((resolve) => window.setTimeout(resolve, 60_000));
              continue;
            }
            if (!payload.stepDone) {
              const next = Number(payload.nextFrom);
              if (!Number.isFinite(next) || next <= from) {
                mark(step, "وقفه");
                if (status) {
                  status.textContent = "ادامه این بخش دریافت نشد. یک دقیقه دیگر دوباره تلاش می‌شود.";
                }
                await new Promise((resolve) => window.setTimeout(resolve, 60_000));
                continue;
              }
              from = next;
              carried = saved;
              continue;
            }
            setStepResult(step, payload.skipped ? "رد شد" : "انجام شد");
            if (payload.done) {
              if (fill) {
                fill.style.width = "100%";
              }
              window.setTimeout(() => window.location.reload(), 700);
              return;
            }
            const nextIndex = index + 1;
            const nextStep = steps[nextIndex]?.getAttribute("data-auto-sync-step");
            if (!nextStep) {
              window.setTimeout(() => window.location.reload(), 700);
              return;
            }
            step = nextStep;
            from = 0;
            carried = 0;
          } catch {
            mark(step, "وقفه");
            if (status) {
              status.textContent = "ارتباط برقرار نشد. یک دقیقه دیگر از همین بخش ادامه داده می‌شود.";
              status.classList.add("text-red-600");
            }
            await new Promise((resolve) => window.setTimeout(resolve, 60_000));
          }
        }
      })();
    });
  }

  WireAutoSync();
  WireDidarSync();
  WireDeveloperLive();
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
      button.textContent = "در حال کپی…";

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
  WireRequestForm();
  WirePurchaseForm();
  WirePurchaseHistory();
  WirePurchaseReview();
  WireDealWorkspace();
  WireProductSearch();
  WireNewsFeed();
})();
