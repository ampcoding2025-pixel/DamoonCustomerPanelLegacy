import config from "../config";

export type DeveloperDocLink = {
  title: string;
  path: string;
  description: string;
};

export type DeveloperDocSection = {
  id: string;
  title: string;
  summary: string;
  items?: Array<{ label: string; value: string; copy?: boolean; mono?: boolean }>;
  steps?: string[];
  notes?: string[];
  links?: DeveloperDocLink[];
  external?: Array<{ title: string; href: string }>;
};

export type DeveloperDocsView = {
  publicBaseUrl: string;
  webhookPreInvoiceUrl: string;
  sections: DeveloperDocSection[];
  panelPages: DeveloperDocLink[];
};

export function BuildDeveloperDocsView(publicBaseUrl = ""): DeveloperDocsView {
  const base = String(publicBaseUrl || config.publicUrl || "").trim().replace(/\/$/, "");
  const webhookPreInvoiceUrl = base ? `${base}/webhooks/didar/pre-invoice` : "PUBLIC_URL/webhooks/didar/pre-invoice";

  const sections: DeveloperDocSection[] = [
    {
      id: "overview",
      title: "نمای کلی",
      summary: "باشگاه مشتریان دامون — اتصال دیدار، webhook پیش‌فاکتور و ارسال SMS از طریق قاصدک.",
      steps: [
        "کلید API دیدار را در تنظیمات پنل ذخیره کنید و داده‌ها را همگام‌سازی کنید.",
        "PUBLIC_URL را در .env تنظیم کنید (آدرس HTTPS عمومی سرور).",
        "Webhook پیش‌فاکتور را در دیدار به آدرس زیر وصل کنید.",
        "ApiKey و lineNumber قاصدک را در بخش پیامک وارد و SMS را فعال کنید.",
        "یک پیش‌فاکتور تست در دیدار ثبت کنید و لاگ‌ها را در وب‌هوک‌ها و پیامک بررسی کنید.",
      ],
      links: [
        { title: "تنظیمات پنل", path: "/developer/settings", description: "کلید API دیدار و سایر اتصال‌ها" },
        { title: "وب‌هوک‌ها", path: "/developer/webhook-logs", description: "لاگ درخواست‌های ورودی" },
        { title: "پیامک", path: "/developer/sms", description: "تنظیم قاصدک و ارسال تست" },
      ],
    },
    {
      id: "env",
      title: "متغیرهای محیطی (.env)",
      summary: "تنظیمات سطح سرور — در git commit نمی‌شوند.",
      items: [
        { label: "PUBLIC_URL", value: base || "(تنظیم نشده)", copy: Boolean(base), mono: true },
        { label: "MONGODB_URI", value: config.mongodbUri ? "•••••••• (تنظیم شده)" : "(تنظیم نشده)" },
        { label: "PORT / HOST", value: `${config.port} / ${config.host}`, mono: true },
        { label: "TRUST_PROXY", value: config.trustProxy ? "1" : "0", mono: true },
        { label: "NODE_ENV", value: config.nodeEnv, mono: true },
      ],
      notes: [
        "PUBLIC_URL باید بدون / در انتها باشد — مثلاً https://example.ngrok-free.dev",
        "برای webhook دیدار، سرور باید از اینترنت با HTTPS در دسترس باشد.",
      ],
    },
    {
      id: "didar",
      title: "اتصال دیدار (CRM)",
      summary: "همگام‌سازی کاربران، شرکت‌ها، مشتریان، معاملات و محصولات از API دیدار.",
      steps: [
        "از پنل دیدار کلید API بگیرید.",
        "در تنظیمات پنل → دیدار → کلید را ذخیره کنید.",
        "از منوی مدیریت هر بخش (مشتریان، معاملات، …) دکمه همگام‌سازی را بزنید.",
      ],
      links: [
        { title: "تنظیمات", path: "/developer/settings", description: "ذخیره کلید API" },
        { title: "مشتریان", path: "/developer/customers", description: "همگام‌سازی مخاطبین" },
        { title: "معاملات", path: "/developer/deals", description: "همگام‌سازی معاملات" },
        { title: "محصولات", path: "/developer/products", description: "همگام‌سازی کاتالوگ" },
      ],
    },
    {
      id: "webhook-pre-invoice",
      title: "Webhook پیش‌فاکتور دیدار",
      summary: "وقتی در دیدار Quote (پیش‌فاکتور) با رویداد Add ثبت می‌شود، دیدار به این آدرس POST می‌زند.",
      items: [
        { label: "Method", value: "POST", mono: true },
        { label: "Content-Type", value: "application/json", mono: true },
        { label: "URL", value: webhookPreInvoiceUrl, copy: true, mono: true },
        {
          label: "Auth",
          value: "DIDAR_WEBHOOK_SECRET via ?secret= or header x-didar-webhook-secret",
          mono: true,
        },
        { label: "پاسخ موفق", value: '{ "ok": true, "smsSent": true|false, "skipped": false }', mono: true },
      ],
      steps: [
        "در .env مقدار DIDAR_WEBHOOK_SECRET را تنظیم کنید.",
        "در دیدار webhook را برای entity Quote و action Add تنظیم کنید.",
        "URL را با ?secret=YOUR_SECRET وارد کنید (یا هدر x-didar-webhook-secret).",
        "پس از ثبت پیش‌فاکتور، صفحه وب‌هوک‌ها را برای جزئیات درخواست ببینید.",
        "اگر SMS فعال باشد و مشتری ثبت‌کننده معامله دسترسی فعال پورتال داشته باشد، پیامک ارسال می‌شود.",
      ],
      notes: [
        "بدون secret معتبر پاسخ 401 برمی‌گردد و authOk در لاگ false است.",
        "پیامک فقط به مشتری ثبت‌کننده معامله (از پورتال) ارسال می‌شود، نه BuyerInfo دیدار.",
        "اگر CanAccessToPanel غیرفعال باشد، حتی با صدور پیش‌فاکتور در دیدار SMS ارسال نمی‌شود.",
        "هر پیش‌فاکتور فقط یک‌بار SMS می‌گیرد (جلوگیری از تکرار).",
        "Payload شامل data (Quote) و meta (actionType, entityId) است.",
      ],
      links: [{ title: "لاگ webhook‌ها", path: "/developer/webhook-logs", description: "فیلتر منبع: دیدار" }],
    },
    {
      id: "sms",
      title: "پیامک (قاصدک)",
      summary: "ارسال SMS پس از webhook پیش‌فاکتور از طریق REST API قاصدک.",
      items: [
        { label: "سامانه", value: "Ghasedak", mono: true },
        { label: "ApiKey", value: "از پنل قاصدک → تنظیمات", mono: false },
        { label: "lineNumber", value: "خط اختصاصی — مثلاً 30005088", mono: true },
      ],
      steps: [
        "در قاصدک ApiKey بسازید و در صورت نیاز IP سرور را whitelist کنید.",
        "در پیامک → ApiKey و lineNumber را ذخیره کنید.",
        "SMS را فعال کنید و ارسال تست انجام دهید.",
        "قالب پیش‌فاکتور در کد (PRE_INVOICE_SMS_TEMPLATE) تعریف شده است.",
      ],
      external: [
        { title: "مستندات Node.js", href: "https://doc.ghasedak.me/nodejs" },
        { title: "ارسال تکی REST", href: "https://doc.ghasedak.me/send-single" },
        { title: "پنل قاصدک", href: "https://ghasedak.me" },
      ],
      links: [{ title: "تنظیمات پیامک", path: "/developer/sms", description: "ApiKey، تست و سوابق" }],
    },
    {
      id: "panel-map",
      title: "نقشه صفحات پنل",
      summary: "هر بخش چه کاری انجام می‌دهد — جزئیات فنی در همین مستندات.",
      links: [],
    },
    {
      id: "troubleshooting",
      title: "عیب‌یابی",
      summary: "مشکلات رایج و محل بررسی.",
      notes: [
        "Webhook نمی‌رسد → PUBLIC_URL و ngrok را چک کنید؛ لاگ وب‌هوک‌ها خالی است؟",
        "Webhook می‌رسد ولی SMS نمی‌رود → پیامک فعال است؟ ApiKey/lineNumber درست؟",
        "خطای قاصدک → IP سرور در whitelist ApiKey؛ اعتبار حساب؛ متن پیامک خالی نباشد.",
        "پیش‌فاکتور تکراری SMS نمی‌گیرد → عمدی است (dedup بر اساس quoteId).",
      ],
      links: [
        { title: "وب‌هوک‌ها", path: "/developer/webhook-logs", description: "کپی لاگ برای بررسی" },
        { title: "پیامک", path: "/developer/sms", description: "سوابق ارسال و خطا" },
      ],
    },
  ];

  const panelPages: DeveloperDocLink[] = [
    { title: "توسعه‌دهنده", path: "/developer", description: "داشبورد و نمودار زنده" },
    { title: "تنظیمات پنل", path: "/developer/settings", description: "دیدار، سپیدار، بله" },
    { title: "مستندات", path: "/developer/docs", description: "همین صفحه" },
    { title: "وب‌هوک‌ها", path: "/developer/webhook-logs", description: "لاگ درخواست‌های ورودی" },
    { title: "پیامک", path: "/developer/sms", description: "قاصدک و سوابق SMS" },
    { title: "پیام‌رسان بله", path: "/developer/bale-messenger", description: "ربات و پیام‌ها" },
    { title: "کاربران / شرکت‌ها / مشتریان / معاملات / محصولات", path: "/developer/members", description: "جدول و همگام‌سازی دیدار" },
  ];

  return {
    publicBaseUrl: base,
    webhookPreInvoiceUrl,
    sections,
    panelPages,
  };
}
