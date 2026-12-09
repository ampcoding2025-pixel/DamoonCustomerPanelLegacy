<!-- Collects operational and maintenance information for the panel handover. -->
# راهنمای تحویل پنل مشتریان دامون

این پنل حساب مشتری، ثبت درخواست خرید، نمایش فاکتور و ابزارهای همگام‌سازی و پشتیبانی را در یک برنامهٔ Express ارائه می‌کند. مسیر مطالعه را از قابلیت موردنیاز خود انتخاب کنید.

## راه‌اندازی توسعه

پیش‌نیازها Node.js نسخهٔ ۲۲ یا بالاتر، npm و یک MongoDB توسعه هستند. نسخهٔ ۲۴ با فایل `.nvmrc` هم‌خوان است.

```powershell
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run dev
```

قبل از اجرای دستور آخر، `MONGODB_URI` را به پایگاه توسعه وصل کنید و `SESSION_SECRET` و مقادیر `DEVELOPER_*` را در فایل محلی تنظیم کنید. برنامه هنگام راه‌اندازی مهاجرت و همگام‌سازی ایندکس‌ها را اجرا می‌کند و حساب اولیهٔ توسعه‌دهنده را می‌سازد. در Bash از `npm` و `cp .env.example .env` استفاده کنید.

با تنظیمات پیش‌فرض، برنامه در `http://localhost:3000` و وضعیت اتصال MongoDB در `/api/health` در دسترس است. تنظیمات سرور از [نمونهٔ متغیرهای محیطی](../.env.example) و [ماژول تنظیمات](../src/config/index.ts) قابل پیگیری هستند.

## از کجا کد را بخوانم؟

| موضوع | مسیر مطالعه |
|---|---|
| بالا آمدن برنامه و ثبت routeها | [server.ts](../src/server.ts) → [app.ts](../src/app.ts) → [pages.ts](../src/routes/pages.ts) |
| نقش‌ها و دسترسی | [انواع حساب](../src/types/user.ts) → [middleware احراز هویت](../src/middleware/auth.ts) → [ناوبری](../src/config/nav.ts) |
| ثبت و مشاهدهٔ درخواست مشتری | [routeهای مشتری](../src/routes/modules/customer.routes.ts) → [درخواست خرید](../src/utils/purchase-request.ts) → [مدل درخواست](../src/models/purchase-request.ts) |
| سبد و ثبت درخواست در مرورگر | [سبد](../src/client/cart.ts) → [فرم خرید](../src/client/purchase.ts) → [صفحهٔ درخواست‌ها](../src/views/requests.ejs) |
| کاتالوگ | [routeهای کاتالوگ](../src/routes/modules/catalog.routes.ts) → [خواندن فایل محصولات](../src/utils/product-catalog.ts) → [فایل‌های Excel](../products/) |
| همگام‌سازی داده‌ها | [پنل توسعه‌دهنده](../src/routes/modules/developer.routes.ts) → [ترتیب مراحل و پیشروی صفحه‌ها](../src/routes/helpers/auto-sync.ts) → [دیدار](../src/utils/didar.ts) و [سپیدار](../src/utils/sepidar.ts) |
| پیش‌فاکتور و پیامک | [route وب‌هوک](../src/routes/webhooks.ts) → [پردازش پیش‌فاکتور](../src/utils/didar-pre-invoice-webhook.ts) → [سرویس پیامک](../src/utils/sms.ts) |
| فاکتورهای حسابداری | [فهرست اتصال‌های SQL و قرارداد مهاجرت به API](SQLSERVER-API-HANDOVER.fa.md) → [خواندن فاکتورها](../src/utils/sql-invoices.ts) |

نقشهٔ کامل پوشه‌ها و محل افزودن کد در [معماری پروژه](ARCHITECTURE.md) آمده است. تنظیمات دیدار، سپیدار و بله در پنل توسعه‌دهنده قرار دارند. تنظیمات و سوابق پیامک از `/developer/sms` و راهنمای تنظیم اتصال‌ها از `/developer/docs` باز می‌شوند.

## گراف پروژه

- [گراف تعاملی](../graphify-out/graph.html) را در مرورگر باز کنید.
- [گزارش Graphify](../graphify-out/GRAPH_REPORT.md) برای مرور خوشه‌ها و نقاط اتصال پرکاربرد است.
- [دادهٔ JSON گراف](../graphify-out/graph.json) برای جست‌وجو با CLI قابل استفاده است.

از ریشهٔ مخزن، با Graphify نصب‌شده می‌توانید گراف ساختاری را در یک پوشهٔ خروجی تازه بسازید. پس از ساخت، سه فایل بالا را از `graphify-stage/graphify-out/` به `graphify-out/` منتقل کنید.

```text
graphify extract . --code-only --out graphify-stage
graphify cluster-only graphify-stage --no-label
graphify query "RunAutoSyncStep" --budget 1200
```

گراف از تحلیل استاتیک کد به دست می‌آید. برای اتصال‌هایی که با مسیرهای HTTP، قالب EJS یا دادهٔ زمان اجرا شکل می‌گیرند، جدول بالا و نقطهٔ ثبت route را بررسی کنید.

## ساخت، استقرار و تحویل دسترسی‌ها

1. در ریشهٔ مخزن `npm run typecheck` و `npm run build` را اجرا کنید. build سرور و قالب‌ها را در `dist/` و CSS و JavaScript مرورگر را در `public/` می‌سازد.
2. پس از build با `npm start` برنامه را اجرا کنید. استقرار به `dist/`، `public/`، `products/`، وابستگی‌های نصب‌شده و تنظیمات محیطی نیاز دارد. نام پوشهٔ دسته‌بندی در `products/` بخشی از شناسهٔ کاتالوگ است و در آدرس‌های ذخیره‌شده استفاده می‌شود.
3. استقرار لینوکس از [سرویس systemd](../deploy/damoon-panel.service) و [اسکریپت نصب](../deploy/install-service.sh) استفاده می‌کند. مسیر کاری سرویس باید ریشهٔ پروژه باشد تا فایل‌های محصولات و تنظیمات محیطی قابل دسترسی باشند.
4. دسترسی مخزن، محیط اجرا، پایگاه داده و پنل سرویس‌های موردنیاز را در کانال جداگانه و امن تحویل دهید. مقادیر واقعی `.env`، کلیدها و دادهٔ مشتری را از بستهٔ تحویل کد خارج کنید.
5. در محیط تست، ورود توسعه‌دهنده، `/api/health`، مشاهدهٔ کاتالوگ و ثبت درخواست با حساب آزمایشی را بررسی کنید. همگام‌سازی دیدار، SQL Server، بله و پیامک به دسترسی و دادهٔ تست سرویس مربوطه نیاز دارند. برای خطاهای رایج [راهنمای عیب‌یابی](troubleshooting.md) را ببینید.
