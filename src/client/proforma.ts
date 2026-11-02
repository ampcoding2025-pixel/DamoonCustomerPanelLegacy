import type { ProformaDecisionView, ProformaSheetView } from "../types/didar";

const MIN_ROWS = 12; // the A4 template always shows 12 item rows
const COLUMNS = ["row", "code", "title", "quantity", "unit", "unitPrice", "total"] as const;
const COLUMN_LABELS = ["ردیف", "کد کالا", "شرح کالا", "تعداد", "واحد", "قیمت واحد", "مبلغ کل"];

type ApiReply = { ok?: boolean; message?: string; proforma?: ProformaSheetView; decision?: ProformaDecisionView };

function valueAt(source: unknown, path: string): string {
  const value = path.split(".").reduce<unknown>((node, key) => (node && typeof node === "object" ? (node as Record<string, unknown>)[key] : ""), source);
  return value == null ? "" : String(value);
}

(function () {
  const id = document.body.getAttribute("data-proforma-id") || "";
  const status = document.querySelector<HTMLElement>("[data-pf-status]");
  const sheet = document.querySelector<HTMLElement>("[data-pf-sheet]");
  const tbody = document.querySelector<HTMLElement>("[data-pf-items]");
  const itemsBox = document.querySelector<HTMLElement>("[data-pf-items-box]");
  const form = document.querySelector<HTMLFormElement>("[data-pf-decision]");
  const answer = document.querySelector<HTMLElement>("[data-pf-answer]");

  document.querySelector("[data-pf-print]")?.addEventListener("click", () => window.print());

  function showStatus(message: string, isError = false): void {
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
    status.classList.toggle("is-error", isError);
  }

  function renderDecision(decision: ProformaDecisionView | null, canceled: boolean): void {
    if (form) form.hidden = Boolean(decision) || canceled;
    if (!answer) return;
    answer.hidden = !decision && !canceled;
    answer.textContent = decision
      ? `${decision.label}${decision.decidedAt ? ` — ${decision.decidedAt}` : ""}${decision.note ? ` — ${decision.note}` : ""}`
      : canceled
        ? "این پیش‌فاکتور لغو شده است."
        : "";
  }

  function render(proforma: ProformaSheetView): void {
    document.querySelectorAll<HTMLElement>("[data-pf]").forEach((el) => {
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
          td.setAttribute("aria-label", `${COLUMN_LABELS[column]}، ردیف ${index + 1}`);
          td.textContent = !item ? "" : key === "row" ? item.row.toLocaleString("fa-IR") : item[key];
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      }
      // 12 rows × 6.36mm fill the fixed items box; more rows shrink so the sheet stays one page.
      itemsBox?.style.setProperty("--pf-row", `${(MIN_ROWS * 6.36) / count}mm`);
    }

    renderDecision(proforma.decision, proforma.canceled);
    if (sheet) sheet.hidden = false;
    showStatus(proforma.canceled ? "این پیش‌فاکتور لغو شده است." : "");
  }

  async function load(): Promise<void> {
    try {
      const res = await fetch(`/api/proformas/${encodeURIComponent(id)}`, { headers: { Accept: "application/json" } });
      const payload = (await res.json()) as ApiReply;
      if (!res.ok || !payload.ok || !payload.proforma) {
        showStatus(payload.message || "دریافت پیش‌فاکتور انجام نشد.", true);
        return;
      }
      render(payload.proforma);
    } catch {
      showStatus("ارتباط با سرور برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.", true);
    }
  }

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitter = (event as SubmitEvent).submitter as HTMLButtonElement | null;
    const decision = submitter?.getAttribute("data-pf-decide") || "";
    if (decision === "rejected" && !window.confirm("آیا از رد این پیش‌فاکتور اطمینان دارید؟")) return;
    if (decision === "approved" && !window.confirm("آیا این پیش‌فاکتور را تأیید می‌کنید؟")) return;

    const buttons = Array.from(form.querySelectorAll<HTMLButtonElement>("button"));
    buttons.forEach((button) => (button.disabled = true));
    showStatus("در حال ثبت پاسخ…");
    try {
      const res = await fetch(`/api/proformas/${encodeURIComponent(id)}/decision`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note: String(new FormData(form).get("note") || "") }),
      });
      const payload = (await res.json()) as ApiReply;
      if (!res.ok || !payload.ok || !payload.decision) {
        showStatus(payload.message || "ثبت پاسخ انجام نشد.", true);
        return;
      }
      renderDecision(payload.decision, false);
      showStatus(payload.message || "پاسخ شما با موفقیت ثبت شد.");
    } catch {
      showStatus("ارتباط با سرور برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.", true);
    } finally {
      buttons.forEach((button) => (button.disabled = false));
    }
  });

  void load();
})();
