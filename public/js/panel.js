"use strict";
(() => {
  // src/client/panel.ts
  (function() {
    const drawer = document.querySelector("[data-panel-drawer]");
    const backdrop = document.querySelector("[data-panel-backdrop]");
    const openButton = document.querySelector("[data-panel-open]");
    const searchInput = document.querySelector("[data-panel-search]");
    const emptyState = document.querySelector("[data-nav-empty]");
    const navItems = Array.from(document.querySelectorAll("[data-nav-item]"));
    const tabButtons = Array.from(document.querySelectorAll("[data-panel-tab]"));
    const welcome = document.querySelector("[data-welcome]");
    function setDrawer(open) {
      document.body.classList.toggle("panel-nav-open", open);
    }
    function wirePurchaseForm() {
      const form = document.querySelector("[data-purchase-form]");
      const hidden = document.querySelector("[data-purchase-items]");
      const cart = document.querySelector("[data-purchase-cart]");
      const empty = document.querySelector("[data-purchase-empty]");
      const submit = document.querySelector("[data-purchase-submit]");
      if (!form || !hidden || !cart) {
        return;
      }
      const itemsField = hidden;
      const cartBox = cart;
      const items = [];
      function toDigits(value) {
        const normalized = value.replace(/[۰-۹]/g, (digit) => String("\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9".indexOf(digit)));
        return Math.max(1, Math.floor(Number(normalized) || 1));
      }
      function renderCart() {
        itemsField.value = JSON.stringify(items.map((item) => ({ id: item.id, quantity: item.quantity })));
        cartBox.innerHTML = "";
        items.forEach((item, index) => {
          const row = document.createElement("div");
          row.className = "flex items-center justify-between gap-3 rounded-2xl bg-paper px-3 py-3";
          const label = document.createElement("span");
          label.className = "min-w-0 text-sm font-medium";
          label.textContent = `${item.title} \xD7 ${item.quantity.toLocaleString("fa-IR")}`;
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "text-xs font-semibold text-red-600 hover:text-red-700";
          remove.textContent = "\u062D\u0630\u0641";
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
      document.querySelectorAll("[data-add-product]").forEach((button) => {
        button.addEventListener("click", () => {
          const id = button.getAttribute("data-product-id") || "";
          const title = button.getAttribute("data-product-title") || "\u0645\u062D\u0635\u0648\u0644";
          if (!id) {
            return;
          }
          const qtyNode = document.querySelector(`[data-qty="${CSS.escape(id)}"]`);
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
    function wireNewsFeed() {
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
    function wireDidarSync() {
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
      let timer = 0;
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
      async function readStatus() {
        const res = await fetch(`${action}/status`, { headers: { Accept: "application/json" } });
        return await res.json();
      }
      function stopPoll() {
        if (timer) {
          window.clearInterval(timer);
          timer = 0;
        }
      }
      function startPoll() {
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
              render({ done: true, error: "\u0648\u0636\u0639\u06CC\u062A \u0633\u06CC\u0646\u06A9 \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.", message: "\u0648\u0636\u0639\u06CC\u062A \u0633\u06CC\u0646\u06A9 \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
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
        render({ running: true, message: "\u0634\u0631\u0648\u0639 \u0633\u06CC\u0646\u06A9...", upserted: 0, total: 0 });
        startPoll();
        void (async () => {
          try {
            const res = await fetch(action, {
              method: "POST",
              headers: { Accept: "application/json" }
            });
            const payload = await res.json();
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
            render({ done: true, error: "\u0634\u0631\u0648\u0639 \u0633\u06CC\u0646\u06A9 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.", message: "\u0634\u0631\u0648\u0639 \u0633\u06CC\u0646\u06A9 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F." });
            syncButton.disabled = false;
            syncButton.textContent = idleLabel;
          }
        })();
      });
      void readStatus().then((payload) => {
        if (payload.running) {
          render(payload);
          startPoll();
        }
      }).catch(() => void 0);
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
})();
