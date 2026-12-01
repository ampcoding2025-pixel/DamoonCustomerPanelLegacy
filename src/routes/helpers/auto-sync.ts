import { GetErrorMessage, GetErrorStatus } from "../../helpers/error";
import { RunDidarSyncPage, type DidarSyncKind } from "../../utils/didar";
import { SyncProductsFromFiles } from "../../utils/product-catalog";
import { RunSepidarProductPage } from "../../utils/sepidar";

/** Order is the dependency order: people before deals, local files before remote product catalogs. */
export const AUTO_SYNC_STEPS = [
  { id: "users", label: "کاربران", detail: "دیدار" },
  { id: "companies", label: "شرکت‌ها", detail: "دیدار" },
  { id: "customers", label: "مشتریان", detail: "دیدار" },
  { id: "product-files", label: "محصولات", detail: "فایل‌های محلی" },
  { id: "sepidar-products", label: "محصولات", detail: "سپیدار" },
  { id: "products", label: "محصولات", detail: "دیدار" },
  { id: "deals", label: "معاملات", detail: "دیدار" },
] as const;

export type AutoSyncStepId = (typeof AUTO_SYNC_STEPS)[number]["id"];

const DIDAR_STEPS = new Set<AutoSyncStepId>(["users", "companies", "customers", "products", "deals"]);

export interface AutoSyncStepResult {
  ok: boolean;
  step: AutoSyncStepId;
  stepIndex: number;
  stepCount: number;
  from: number;
  nextFrom: number;
  upserted: number;
  total: number;
  message: string;
  error: string;
  stepDone: boolean;
  skipped: boolean;
  done: boolean;
  retry: boolean;
}

function stepAt(stepId: string): { id: AutoSyncStepId; index: number } {
  const index = AUTO_SYNC_STEPS.findIndex((step) => step.id === stepId);
  const resolved = index >= 0 ? index : 0;
  return { id: AUTO_SYNC_STEPS[resolved].id, index: resolved };
}

function finish(input: Omit<AutoSyncStepResult, "stepCount" | "done">): AutoSyncStepResult {
  const stepCount = AUTO_SYNC_STEPS.length;
  return {
    ...input,
    stepCount,
    done: input.stepDone && input.stepIndex >= stepCount - 1,
  };
}

/** Runs one page of one section. The caller advances `from` until `stepDone`, then moves to the next id. */
export async function RunAutoSyncStep(stepId: string, from: number, upserted: number): Promise<AutoSyncStepResult> {
  const step = stepAt(stepId);
  const start = Math.max(0, Math.floor(from) || 0);
  const prior = Math.max(0, Math.floor(upserted) || 0);

  try {
    if (step.id === "product-files") {
      const result = await SyncProductsFromFiles();
      const message = result.upserted
        ? `${result.upserted.toLocaleString("fa-IR")} محصول از فایل‌های محلی ذخیره شد${result.removed ? ` و ${result.removed.toLocaleString("fa-IR")} مورد حذف‌شده پاک شد` : ""}.`
        : "در پوشه محصولات موردی برای ذخیره پیدا نشد.";
      return finish({
        ok: true,
        step: step.id,
        stepIndex: step.index,
        from: 0,
        nextFrom: 0,
        upserted: result.upserted,
        total: result.upserted,
        message,
        error: "",
        stepDone: true,
        skipped: false,
        retry: false,
      });
    }

    if (step.id === "sepidar-products") {
      const page = await RunSepidarProductPage(start > 0 ? start : 1, prior);
      return finish({
        ok: true,
        step: step.id,
        stepIndex: step.index,
        from: start > 0 ? start : 1,
        nextFrom: page.nextOffset,
        upserted: page.upserted,
        total: page.total,
        message: page.message,
        error: "",
        stepDone: page.done,
        skipped: false,
        retry: false,
      });
    }

    if (DIDAR_STEPS.has(step.id)) {
      const page = await RunDidarSyncPage(step.id as DidarSyncKind, start);
      return finish({
        ok: true,
        step: step.id,
        stepIndex: step.index,
        from: start,
        nextFrom: page.nextFrom,
        upserted: page.upserted,
        total: page.total,
        message: page.message,
        error: "",
        stepDone: page.done,
        skipped: false,
        retry: false,
      });
    }

    return finish({
      ok: true,
      step: step.id,
      stepIndex: step.index,
      from: start,
      nextFrom: start,
      upserted: prior,
      total: prior,
      message: "این بخش قابل همگام‌سازی نیست.",
      error: "",
      stepDone: true,
      skipped: true,
      retry: false,
    });
  } catch (err) {
    const status = GetErrorStatus(err);
    const message = GetErrorMessage(err, "همگام‌سازی این بخش انجام نشد.");
    const skipped = status === 400;
    return finish({
      ok: skipped,
      step: step.id,
      stepIndex: step.index,
      from: start,
      nextFrom: start,
      upserted: prior,
      total: prior,
      message: skipped ? `${message} این بخش رد شد.` : message,
      error: skipped ? "" : message,
      stepDone: skipped,
      skipped,
      retry: !skipped,
    });
  }
}
