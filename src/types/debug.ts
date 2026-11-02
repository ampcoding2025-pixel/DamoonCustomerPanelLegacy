export const DEBUG_SECTIONS = {
  purchase: {
    label: "درخواست خرید",
    hint: "دریافت لحظه‌ای معاملات و فاکتورها از API دیدار برای مشتریان.",
  },
  expert: {
    label: "پنل کارشناس",
    hint: "دریافت لحظه‌ای فهرست و جزئیات معاملات کارشناس از API دیدار.",
  },
  sync: {
    label: "پیشرفت همگام‌سازی",
    hint: "Polling وضعیت همگام‌سازی دیدار در مرورگر هنگام همگام‌سازی.",
  },
  news: {
    label: "اخبار زنده",
    hint: "بارگذاری تدریجی اخبار دامون در منوی کناری.",
  },
  developer: {
    label: "داشبورد توسعه‌دهنده",
    hint: "نمایش بلوک آمار زنده و نمودار در صفحه توسعه‌دهنده.",
  },
} as const;

export type DebugSectionId = keyof typeof DEBUG_SECTIONS;

export type DebugSectionFlags = Record<DebugSectionId, boolean>;

export function EmptyDebugSectionFlags(): DebugSectionFlags {
  return {
    purchase: false,
    expert: false,
    sync: false,
    news: false,
    developer: false,
  };
}

export function IsDebugSectionId(value: unknown): value is DebugSectionId {
  return typeof value === "string" && value in DEBUG_SECTIONS;
}
