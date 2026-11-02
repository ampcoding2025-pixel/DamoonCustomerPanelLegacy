"use strict";
(() => {
  // src/client/proforma.ts
  var MIN_ROWS = 12;
  var COLUMNS = ["row", "code", "title", "quantity", "unit", "unitPrice", "total"];
  var COLUMN_LABELS = ["\u0631\u062F\u06CC\u0641", "\u06A9\u062F \u06A9\u0627\u0644\u0627", "\u0634\u0631\u062D \u06A9\u0627\u0644\u0627", "\u062A\u0639\u062F\u0627\u062F", "\u0648\u0627\u062D\u062F", "\u0642\u06CC\u0645\u062A \u0648\u0627\u062D\u062F", "\u0645\u0628\u0644\u063A \u06A9\u0644"];
  function valueAt(source, path) {
    const value = path.split(".").reduce((node, key) => node && typeof node === "object" ? node[key] : "", source);
    return value == null ? "" : String(value);
  }
  (function() {
    const id = document.body.getAttribute("data-proforma-id") || "";
    const status = document.querySelector("[data-pf-status]");
    const sheet = document.querySelector("[data-pf-sheet]");
    const tbody = document.querySelector("[data-pf-items]");
    const itemsBox = document.querySelector("[data-pf-items-box]");
    const form = document.querySelector("[data-pf-decision]");
    const answer = document.querySelector("[data-pf-answer]");
    document.querySelector("[data-pf-print]")?.addEventListener("click", () => window.print());
    function showStatus(message, isError = false) {
      if (!status) return;
      status.textContent = message;
      status.hidden = !message;
      status.classList.toggle("is-error", isError);
    }
    function renderDecision(decision, canceled) {
      if (form) form.hidden = Boolean(decision) || canceled;
      if (!answer) return;
      answer.hidden = !decision && !canceled;
      answer.textContent = decision ? `${decision.label}${decision.decidedAt ? ` \u2014 ${decision.decidedAt}` : ""}${decision.note ? ` \u2014 ${decision.note}` : ""}` : canceled ? "\u0627\u06CC\u0646 \u067E\u06CC\u0634\u200C\u0641\u0627\u06A9\u062A\u0648\u0631 \u0644\u063A\u0648 \u0634\u062F\u0647 \u0627\u0633\u062A." : "";
    }
    function render(proforma) {
      document.querySelectorAll("[data-pf]").forEach((el) => {
        el.textContent = valueAt(proforma, el.getAttribute("data-pf") || "");
      });
      if (tbody) {
        tbody.replaceChildren();
        const count = Math.max(MIN_ROWS, proforma.items.length);
        for (let index = 0; index < count; index += 1) {
          const item = proforma.items[index];
          const tr = document.createElement("tr");
          COLUMNS.forEach((key, column) => {
            const td = document.createElement("td");
            td.setAttribute("aria-label", `${COLUMN_LABELS[column]}\u060C \u0631\u062F\u06CC\u0641 ${index + 1}`);
            td.textContent = !item ? "" : key === "row" ? item.row.toLocaleString("fa-IR") : item[key];
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        }
        itemsBox?.style.setProperty("--pf-row", `${MIN_ROWS * 6.36 / count}mm`);
      }
      renderDecision(proforma.decision, proforma.canceled);
      if (sheet) sheet.hidden = false;
      showStatus(proforma.canceled ? "\u0627\u06CC\u0646 \u067E\u06CC\u0634\u200C\u0641\u0627\u06A9\u062A\u0648\u0631 \u0644\u063A\u0648 \u0634\u062F\u0647 \u0627\u0633\u062A." : "");
    }
    async function load() {
      try {
        const res = await fetch(`/api/proformas/${encodeURIComponent(id)}`, { headers: { Accept: "application/json" } });
        const payload = await res.json();
        if (!res.ok || !payload.ok || !payload.proforma) {
          showStatus(payload.message || "\u062F\u0631\u06CC\u0627\u0641\u062A \u067E\u06CC\u0634\u200C\u0641\u0627\u06A9\u062A\u0648\u0631 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.", true);
          return;
        }
        render(payload.proforma);
      } catch {
        showStatus("\u0627\u0631\u062A\u0628\u0627\u0637 \u0628\u0627 \u0633\u0631\u0648\u0631 \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u0634\u062F. \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.", true);
      }
    }
    form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const submitter = event.submitter;
      const decision = submitter?.getAttribute("data-pf-decide") || "";
      if (decision === "rejected" && !window.confirm("\u067E\u06CC\u0634\u200C\u0641\u0627\u06A9\u062A\u0648\u0631 \u0631\u062F \u0634\u0648\u062F\u061F")) return;
      if (decision === "approved" && !window.confirm("\u067E\u06CC\u0634\u200C\u0641\u0627\u06A9\u062A\u0648\u0631 \u062A\u0623\u06CC\u06CC\u062F \u0634\u0648\u062F\u061F")) return;
      const buttons = Array.from(form.querySelectorAll("button"));
      buttons.forEach((button) => button.disabled = true);
      showStatus("\u062F\u0631 \u062D\u0627\u0644 \u062B\u0628\u062A \u067E\u0627\u0633\u062E\u2026");
      try {
        const res = await fetch(`/api/proformas/${encodeURIComponent(id)}/decision`, {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ decision, note: String(new FormData(form).get("note") || "") })
        });
        const payload = await res.json();
        if (!res.ok || !payload.ok || !payload.decision) {
          showStatus(payload.message || "\u062B\u0628\u062A \u067E\u0627\u0633\u062E \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.", true);
          return;
        }
        renderDecision(payload.decision, false);
        showStatus(payload.message || "\u067E\u0627\u0633\u062E \u0634\u0645\u0627 \u062B\u0628\u062A \u0634\u062F.");
      } catch {
        showStatus("\u0627\u0631\u062A\u0628\u0627\u0637 \u0628\u0627 \u0633\u0631\u0648\u0631 \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u0634\u062F. \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.", true);
      } finally {
        buttons.forEach((button) => button.disabled = false);
      }
    });
    void load();
  })();
})();
