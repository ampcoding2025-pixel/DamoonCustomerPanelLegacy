# AS-IS Architecture & Holistic Review

**Product:** Damoon Customer Club (باشگاه مشتریان دامون)  
**Repository:** `customer`  
**Branch context:** `MaryamAlipoor`  
**Reviewer stance:** Senior full-stack / software architect  
**Date:** 2026-12-09  

This document describes the system **as it exists today** — requirements inferred from code, layering, coupling, Clean Architecture fit, SOLID/DI findings, and how layers wire together. It is an audit report, not a redesign.

Companion document: [README-TO-BE.md](./README-TO-BE.md).  
AS-IS process maps (BPMN 2.0 for bpmn.io): [bpmn/as-is/](./bpmn/as-is/).

---

## 1. Executive summary

Damoon Customer Club is a **server-rendered Express application** with TypeScript, EJS views, Tailwind CSS, and selective React (AG Grid) client bundles. It serves four roles (developer, member, customer, expert) and integrates **Didar CRM**, optional **SQL Server / Sepidar invoices**, **Bale**, and **Ghasedak SMS**.

Architecturally the codebase is a **modular monolith with a utils-centric core**:

| Dimension | AS-IS verdict |
|-----------|---------------|
| Clean Architecture | **Partial** — folder names suggest layers; dependency rule is not enforced |
| Loose coupling | **Low (~3/10)** — static imports, concrete models in routes, few ports/adapters |
| Dependency Injection | **Absent as a practice** — no DI container; composition via module imports |
| Testability | **Weak** — no automated unit/integration test suite found |
| Delivery model | Works well as a **product panel**; harder to evolve integrations safely |

The product is **functionally rich**. The main architectural debt is **concentration of domain + infrastructure in large `utils/` modules**, with a `services/` façade that mostly re-exports those utils and is rarely the actual import path used by routes.

**Gap to TO-BE (detail in §15):** roughly **~70% refactor effort remaining**; rendering is **SSR-first hybrid** (EJS + CSR islands); server-side pagination is **partial** (strong on developer grids/logs, weak/capped on some customer lists).

---

## 2. Functional requirements (as implemented)

### 2.1 Identity & access

| Capability | Evidence |
|------------|----------|
| Login (member / developer / customer / expert) | `src/routes/modules/auth.routes.ts` |
| Registration (members; feature-flagged) | Auth routes + `utils/settings.ts` |
| Session auth + role guards | `src/middleware/auth.ts` |
| Captcha (+ optional login disable) | `utils/captcha.ts`, `LOGIN_CAPTCHA_ENABLED` |
| Seeded developer / branch admin | `src/db/seed.ts` |

### 2.2 Role capabilities

| Role | What the app provides today |
|------|-----------------------------|
| **Developer** | Didar grids/sync, settings (Didar/Bale/SMS/Sepidar), payments review, webhook/SMS logs, docs, member tooling |
| **Member** | Internal dashboard + account |
| **Customer** | Catalog, purchase requests (+ files), history/proforma, finance/SQL invoices, payments, reports, account |
| **Expert** | Deal workspace (gated by `EXPERT_PANEL_ENABLED`, default off) |

Navigation is centralized in `src/config/nav.ts`.

### 2.3 Domain features

| Area | Behaviour | Primary modules |
|------|-----------|-----------------|
| Product catalog | Excel/file-backed catalog matched to Didar products | `utils/product-catalog.ts`, `catalog.routes.ts` |
| Purchase requests | Create Didar deals + local `PurchaseRequest`; history; attachments | `utils/purchase-request.ts`, `customer.routes.ts`, `purchase.routes.ts` |
| Finance / invoices | SQL Server views scoped to owned deals | `utils/sql-invoices.ts`, `db/sqlserver.ts` |
| Payments | Customer submits; developer reviews | `utils/customer-payments.ts`, `payments.routes.ts` |
| Didar CRM sync | Users, companies, customers, products, deals → Mongo | `utils/didar.ts`, `developer.routes.ts` |
| Pre-invoice webhook | Didar callback → log + optional SMS | `routes/webhooks.ts`, `didar-pre-invoice-webhook.ts`, `sms.ts` |
| Bale | Token, users, outbound messaging, webhook **URL registration** | `utils/bale.ts`, `bale.routes.ts` |
| SMS | Ghasedak send + logs | `utils/sms.ts`, `sms.routes.ts` |
| Settings | Mongo singleton for API keys / flags | `utils/settings.ts`, `settings.routes.ts` |

### 2.4 Known functional gaps (AS-IS)

1. **Bale inbound webhook is incomplete:** code builds `/webhooks/bale/:secret` and implements `ProcessBaleWebhookBody`, but **no Express route** mounts that path (registration without receiver).
2. **Didar pre-invoice webhook** records `authOk: true` without verifying a shared secret/signature in the handler.
3. Expert panel is present but **disabled by default**.

---

## 3. Non-functional requirements (as observed)

### 3.1 Security

| Control | Present? | Notes |
|---------|----------|-------|
| Helmet + CSP | Yes | `app.ts` |
| Mongo-backed sessions | Yes | `express-session` + `connect-mongo` |
| Password hashing | Yes | bcrypt via `utils/password.ts` |
| Login/register captcha | Yes (login optional) | Session HMAC captcha |
| CSRF protection | **No** | Relies on SameSite cookies |
| HTTP rate limiting | **No** | Auth lockout only (captcha failures) |
| CORS | Permissive | `cors()` with defaults |
| Webhook authentication | **Weak / missing** | Didar handler; Bale route missing |
| Upload constraints | Yes | Type/size limits in purchase files |

### 3.2 Reliability & operations

- Boot: Mongo connect → migrate → index sync → seed → listen (`server.ts`).
- Graceful shutdown on SIGINT/SIGTERM.
- Morgan HTTP logging; EJS/JSON error handler.
- Webhook audit collection (`webhook-log`).
- **No** structured logging, metrics, or APM hooks.
- CI: typecheck-focused; no full test gate observed.

### 3.3 Performance characteristics

- `ExposeUser` middleware can load **settings, Bale token, and product catalog** for authenticated requests — global cost on the hot path (`middleware/auth.ts`).
- Didar sync uses long timeouts; developer sync UI can block for extended periods.
- In-memory + Mongo day-bucket cache (`utils/cache.ts`); settings short TTL.

### 3.4 UX / locale

- Persian UI, RTL shells (`lang="fa"`, `dir="rtl"`).
- Mixed LTR for codes, phones, technical fields.

### 3.5 Deployability

| Item | AS-IS |
|------|-------|
| Runtime | Node.js ≥ 22 |
| Build | Tailwind + esbuild client + esbuild/server bundle + copy EJS |
| Config | `.env` / `.env.example` |
| Process packaging | `deploy/` systemd scripts; **no Dockerfile** in tree |

---

## 4. User stories (AS-IS — derived from behaviour)

### Developer
- As a developer, I want to sync Didar entities into Mongo so staff can browse CRM data offline from Didar latency.
- As a developer, I want to store integration secrets (Didar, Bale, SMS, Sepidar) so environments are configurable without redeploying code for every key change.
- As a developer, I want webhook/SMS logs so I can diagnose customer notification failures.
- As a developer, I want to review customer payment reports so finance can approve or reject them.

### Member
- As a member, I want a simple authenticated panel and account page so I can access internal club tooling.

### Customer
- As a customer, I want to search the catalog and submit a purchase request (items/files/notes) so a Didar deal is created for follow-up.
- As a customer, I want request history and invoice/proforma visibility so I understand order status.
- As a customer, I want to submit payment evidence and see finance summaries so my account state is clear.

### Expert (when enabled)
- As an expert, I want to open my deals and update workspace documents so I can process customer orders.

---

## 5. Technical requirements & stack by layer

```
┌─────────────────────────────────────────────────────────────┐
│  PRESENTATION                                               │
│  EJS views · Tailwind 4 · esbuild IIFE bundles              │
│  React 19 + AG Grid (developer/catalog grids)               │
├─────────────────────────────────────────────────────────────┤
│  APPLICATION (HTTP)                                         │
│  Express 5 · route modules · middleware · session           │
├─────────────────────────────────────────────────────────────┤
│  DOMAIN / APPLICATION LOGIC (de facto)                      │
│  src/utils/*  (+ thin src/services/* re-exports)            │
├─────────────────────────────────────────────────────────────┤
│  INFRASTRUCTURE                                             │
│  MongoDB/Mongoose · SQL Server (mssql) · Didar HTTP         │
│  Bale HTTP · Ghasedak SMS · disk storage · connect-mongo    │
└─────────────────────────────────────────────────────────────┘
```

### 5.1 Presentation layer

| Tech | Role |
|------|------|
| EJS | Server-rendered pages + partials (`src/views/`) |
| Tailwind CSS 4 | Design system / utility CSS |
| TypeScript client | Cart, purchase UX, auth helpers (`src/client/`) |
| React + AG Grid | Data-heavy developer/catalog tables |
| esbuild | Bundle client to `public/js` (IIFE) |

### 5.2 Backend / application layer

| Tech | Role |
|------|------|
| Express 5 | HTTP server |
| TypeScript | Server source (`tsx` in dev; bundled for prod) |
| express-session | Auth session |
| Helmet, Morgan, CORS | Cross-cutting HTTP concerns |

### 5.3 Data & integration layer

| Tech | Role |
|------|------|
| MongoDB + Mongoose | Primary app data + Didar mirrors + sessions |
| SQL Server (`mssql`) | Accounting invoices (Sepidar-related views) |
| Didar REST | CRM source of truth for deals/customers/products |
| Bale Bot API | Messaging |
| Ghasedak | SMS |
| Local filesystem | Purchase request attachments |

### 5.4 Tooling

Node 22+, npm, Tailwind CLI, esbuild, TypeScript, optional Graphify/docs artifacts.

---

## 6. How layers wire today

### 6.1 Runtime composition root

```
server.ts
  → ConnectMongo / migrate / indexes / Seed* / cache
  → createApp()  [app.ts]
       → helmet, cors, morgan, parsers, static
       → session (MongoStore on mongoose client)
       → ExposeUser
       → webhooks → pages → api
       → NotFound → ErrorHandler
```

### 6.2 Typical request path

```
HTTP
 → route module (routes/modules/*.routes.ts)
   → auth middleware (role gate)
   → direct Mongoose model calls  AND/OR
   → utils/* functions (domain + I/O mixed)
   → occasionally services/didar/DidarHttp
 → EJS render or JSON
```

### 6.3 Import graph (dependency direction)

- **Routes → utils / models / middleware / config** (concrete).
- **Utils → models + fetch/SQL + other utils** (concrete).
- **`services/`** documents “prefer importing from here” (`services/index.ts`) but **PurchaseService / BaleService largely re-export `utils/`**; most routes still import utils directly.
- **No DI container**, no constructor injection of repositories/gateways, no interface-based ports consumed by application services.

### 6.4 Coupling heat map (largest modules)

| Approx. size | Module | Why it matters |
|-------------:|--------|----------------|
| ~53 KB | `utils/didar.ts` | Sync, search, deals, credentials side-effects |
| ~48 KB | `utils/purchase-request.ts` | Purchase lifecycle + Didar + history |
| ~33 KB | `utils/didar-view.ts` | Presentation mapping used widely |
| ~29 KB | `utils/bale.ts` | Messaging + incomplete webhook story |
| ~27 KB | `routes/modules/developer.routes.ts` | Many concerns in one router |
| ~22 KB | `utils/product-catalog.ts` | Also pulled from `ExposeUser` |

---

## 7. Loose coupling assessment

Loose coupling is desired so the system gains **maintainability**, **interception**, **extensibility**, **testability**, and **independent parallel development**. Against those benefits:

| Benefit | AS-IS score (1–10) | Why |
|---------|-------------------:|-----|
| **Maintainability** | 3 | God modules; high cognitive load; changes ripple through utils |
| **Interception** | 4 | Express middleware exists; no use-case pipeline for cross-cutting policies/metrics |
| **Extensibility** | 3 | New CRM/payment behaviour usually means editing large concrete modules |
| **Testability** | 2 | Static mongoose/`fetch` imports; **no test suite**; hard to substitute doubles |
| **Independent parallel development** | 3 | Frequent conflict zones (`didar.ts`, `purchase-request.ts`, `developer.routes.ts`) |
| **Overall loose coupling** | **3 / 10** | Modular folders, but **tight concrete wiring** |

### 7.1 What already helps coupling (partially)

- Feature route modules (`Create*Routes`) instead of one mega-router file.
- Shared helpers (`helpers/http`, `helpers/error`).
- A thin Didar HTTP helper (`services/didar/DidarHttp.ts`).
- Types isolated under `src/types/`.
- Config and nav centralized.

### 7.2 What hurts coupling

- Routes depend on **concrete Mongoose models**.
- Domain logic lives next to infrastructure I/O inside `utils/`.
- Hidden singletons (settings cache, SQL pool, Didar sync state).
- Global middleware doing application work (`ExposeUser` + catalog load).
- `services/` layer is **aspirational**, not the real boundary.

---

## 8. Clean Architecture — AS-IS verdict

**Verdict: Partial / mostly not Clean Architecture.**

Clean Architecture requires the **dependency rule**: inner layers (entities/use-cases) must not depend on outer layers (DB, HTTP frameworks, UI).

| Layer idea | Project folder | Reality |
|------------|----------------|---------|
| Entities | `models/`, `types/` | Models are Mongoose schemas (framework-bound) |
| Use cases | intended `services/` | Mostly re-exports; real use cases in `utils/` + routes |
| Interface adapters | routes, view mappers | Routes orchestrate + persist directly |
| Frameworks/drivers | Express, Mongo, SQL, Didar | Leak into utils and middleware |

**Example dependency-rule tensions:**

1. `developer.routes.ts` queries Mongoose collections directly for grids/stats.
2. `utils/didar.ts` mixes HTTP, persistence, and business orchestration.
3. `ExposeUser` loads catalog/settings — application behaviour in middleware.
4. Purchase creation is orchestrated inside route handlers calling fat utils.

Folder layout in `docs/ARCHITECTURE.md` **describes a desired separation**; runtime dependencies **do not enforce** it.

---

## 9. SOLID principles — AS-IS violations

### 9.1 Single Responsibility (SRP) — frequently violated

- `developer.routes.ts`: sync, grids, stats, deal actions, access tooling.
- `didar.ts` / `purchase-request.ts` / `bale.ts`: multiple reasons to change.
- `ExposeUser`: session repair + nav + settings + catalog prefetch.

### 9.2 Open/Closed (OCP) — weakly supported

- Extending Didar endpoints often means editing path lists and sync steps inside closed modules.
- Feature flags exist (expert panel, captcha), but integration behaviour is not plugin-shaped.

### 9.3 Liskov Substitution (LSP) — low risk today

- Little inheritance; custom errors are straightforward. Not a primary pain point.

### 9.4 Interface Segregation (ISP) — violated in practice

- Consumers import wide surfaces from `didar.ts` / `purchase-request.ts` / `didar-view.ts` rather than narrow ports (`IDealWriter`, `ICatalogReader`, etc.).

### 9.5 Dependency Inversion (DIP) — systematically violated

- High-level modules (routes, orchestration utils) depend on **low-level concretions** (Mongoose models, `fetch`, SQL pool), not abstractions.
- Secrets and clients are resolved via module-level getters (`GetDidarApiKey`, etc.), not injected collaborators.

---

## 10. Dependency Injection — AS-IS

| Practice | Status |
|----------|--------|
| DI container (tsyringe / Inversify / custom) | **Not used** |
| Constructor injection of services | **Not used** |
| Interface + adapter registration at composition root | **Not used** |
| Composition root | Informal: `server.ts` + `app.ts` + static imports |
| Test doubles / fakes | No first-class seams |

**Implication:** the team cannot currently realize DI’s intended benefits (swap implementations, intercept calls, test in isolation, develop layers in parallel) without first introducing ports and a composition root.

`connect-mongo` wired in `app.ts` is a good example of **composition at the edge** — but that pattern is not repeated for Didar/Bale/SMS/SQL/catalog.

---

## 11. Architecture style label (AS-IS)

**Best fit label:** *Modular monolith / transaction script with MVC-ish presentation*, trending toward a service layer that is **not yet real**.

Not:

- Microservices
- Strict Clean Architecture
- Hexagonal/ports-and-adapters (except nascent Didar HTTP helper)
- Event-driven core (webhooks exist as side integrations)

---

## 12. Risk register (architecture & quality)

| Risk | Impact | Likelihood |
|------|--------|------------|
| God modules (`didar`, `purchase-request`) | High change cost / regressions | High |
| Missing Bale webhook route | Broken inbound messaging | High if Bale enabled |
| Unauthenticated Didar webhook | Spoofed pre-invoice/SMS | Medium–High |
| Catalog load on every auth request | Latency under load | Medium |
| No automated tests | Refactors unsafe | High |
| Permissive CORS + no CSRF | Session abuse vectors | Medium |
| `services/` unused façade | False sense of layering | Medium (process) |

---

## 13. Evidence index (primary files)

| Concern | Paths |
|---------|-------|
| Boot / wiring | `src/server.ts`, `src/app.ts` |
| Routes aggregate | `src/routes/pages.ts`, `src/routes/api.ts`, `src/routes/webhooks.ts` |
| AuthZ | `src/middleware/auth.ts` |
| Domain bulk | `src/utils/didar.ts`, `purchase-request.ts`, `bale.ts`, `settings.ts` |
| Services façade | `src/services/index.ts`, `PurchaseService.ts`, `BaleService.ts` |
| Models | `src/models/*` |
| Client | `src/client/*` |
| Documented intent | `docs/ARCHITECTURE.md`, `docs/HANDOVER.md` |

---

## 14. Bottom line (AS-IS)

The system is a **successful product-shaped monolith** with clear roles and real integrations. It is **not** currently a Clean Architecture / DI-driven system. Layers are **organizational**, not **enforced**. Loose coupling is **low**, which directly limits maintainability, interception, extensibility, testability, and parallel development — the benefits DI is meant to unlock.

---

## 15. Gap to TO-BE — refactor %, debt, bugs, NFRs, rendering & data loading

This section answers: *how far are we from TO-BE, what is painful today, and how the app actually renders and pages data.*

### 15.1 Rendering model — SSR, CSR, or hybrid?

| Mode | Used? | Where |
|------|------:|-------|
| **SSR (primary)** | **Yes** | Express `res.render(...)` + EJS for almost all panel pages (login, dashboard, requests, finance, settings, …) |
| **CSR / SPA** | **No** as the main app | There is no React Router SPA shell for the product |
| **CSR islands (secondary)** | **Yes** | esbuild IIFE bundles (`public/js/panel.js`, purchase/cart/search, …) enhance SSR pages via `fetch` JSON APIs |
| **React CSR widgets** | **Yes** | AG Grid tables (developer/catalog) hydrate/interact in the browser after the SSR shell |

**Verdict:** **SSR-first hybrid** (classic multi-page app + progressive enhancement). Not a pure CSR SPA; not RSC/Next.js. Server owns first HTML; browser owns interactivity and some paged JSON.

```
Browser ← HTML (EJS SSR)
       ← CSS / JS bundles
       ← JSON APIs (history, grids, sync status, cart, search, news, …)
```

### 15.2 Server-side pagination — do we have it?

| Surface | Server-side pagination? | Notes |
|---------|------------------------:|-------|
| Developer Didar grids (users/companies/customers/products/deals) | **Yes** | `PagedDidarFind` / `didar-grid-query` (`skip` + `limit` + `total`) |
| Webhook logs | **Yes** | `skip` / `limit` |
| SMS logs | **Yes** | `skip` / `limit` |
| Bale messages / Bale users | **Yes** | Parsed page + `skip` / `limit` |
| Customer payment **review** (developer) | **Yes** | Fixed page size + skip |
| Product catalog search / list APIs | **Partial** | `skip` / `limit` on Didar product queries; Excel catalog is file-scanned/cached, not a DB pager |
| Purchase **history** UI | **Partial** | Client calls `/purchase-requests/history?page=…` (paged API), but local Mongo pull is also **capped** (e.g. `.limit(100)`) — not infinite-scale |
| Customer payments list (customer) | **Weak** | `.limit(100)` style caps — not a full pager UX |
| Expert deal list | **Partial** | View-level pager when provided |
| News pane | **Yes** | `?page=` JSON |

**Verdict:** Server-side pagination **exists and is used on staff/integration list screens**. It is **not universal**. Several customer-facing lists still use **hard caps** or hybrid fetch+cap patterns. TO-BE should standardize **cursor or page/limit + total** on every unbounded collection.

### 15.3 Initial loading time (what hurts first paint / TTFB)

| Factor | Impact | AS-IS behaviour |
|--------|--------|-----------------|
| SSR HTML assembly | Medium | Every panel hit runs auth middleware + EJS render |
| Session + `ExposeUser` | Medium | Session load, nav build, settings touch; **full catalog preload removed for non-customers** (P0-3) — customers may still pay catalog cost for nav |
| Client JS parse/execute | Medium | `panel.js` and feature bundles on many pages |
| AG Grid pages | High after paint | Shell SSR, then JSON grid fetch — perceived “second load” |
| Didar / SQL cold paths | High when hit | Long HTTP timeouts; finance pages depend on SQL Server availability |
| Excel catalog (`LoadProductCatalog`) | High when invoked | Reads `products/**/*.xlsx` via ExcelJS — expensive vs Mongo query |
| No critical CSS / route-based code split beyond esbuild entrypoints | Medium | Heavier than necessary on simple pages |

**Rough expectation (local / small data):** dashboard HTML often feels fine; **developer sync + catalog + finance** are the slow/fragile paths. There is **no measured RUM/APM budget** in AS-IS — TO-BE should define p95 TTFB / LCP targets.

### 15.4 Percentage refactoring needed to reach TO-BE

Percentages = **remaining intentional change effort** toward [README-TO-BE.md](./README-TO-BE.md) (not “lines of code broken”). P0 security/hot-path items are already done on `MaryamAlipoor` and are subtracted from security % below.

| Area | Share of TO-BE effort | Done ≈ | **Remaining ≈** | What “done” means |
|------|----------------------:|-------:|----------------:|-------------------|
| Security & webhook correctness | 10% | 55% | **~45%** | Rate limit, CORS allowlist, CSRF, prod session secret hygiene, idempotent webhooks |
| Hot-path / performance hygiene | 10% | 40% | **~60%** | Catalog on-demand everywhere, sync off HTTP worker, cache invalidation policy, pagination everywhere |
| Split god modules (`didar`, `purchase-request`, fat routes) | 20% | 5% | **~95%** | Files ≤ ~400–500 LOC with one reason to change |
| Real use-cases + ports (DIP) | 25% | 5% | **~95%** | `application/` services; routes thin; no mongoose in use cases |
| DI / composition root | 10% | 0% | **~100%** | Constructor injection at bootstrap |
| Automated tests | 15% | 0% | **~100%** | Unit + adapter contract tests in CI |
| Observability & ops | 5% | 10% | **~90%** | Structured logs, correlation id, richer `/health` |
| UX consistency (nav, empty states, slow-path feedback) | 5% | 25% | **~75%** | Predictable loading/error patterns; sidebar modes stable |

**Weighted overall remaining refactor to TO-BE: ~70%**  
*(≈ 30% of the TO-BE journey complete if counting docs + P0 fixes; the hard architecture/test work is still ahead.)*

**Codebase touch estimate (where rewrites concentrate):**

| Layer | Needs structural refactor |
|-------|--------------------------:|
| EJS / Tailwind presentation | **~15–25%** |
| Client islands (TS/React grids) | **~25–35%** (mostly API contract cleanup) |
| Route modules | **~50–60%** (thin controllers) |
| `utils/*` domain+I/O blobs | **~75–85%** |
| `services/*` façade | **~90%** (must become real or be deleted) |
| Bootstrap / DI | **~100%** new |
| Tests | **~100%** new |

### 15.5 Technical debt — “horrible” / high-cost areas

1. **God modules** — `utils/didar.ts` (~53KB), `utils/purchase-request.ts` (~48KB), large `developer.routes.ts`: sync, HTTP, persistence, and UI mapping in one place.
2. **Fake service layer** — `src/services/*` mostly re-exports `utils/`; routes still import utils → false sense of Clean Architecture.
3. **No DI / no ports** — impossible to unit-test purchase/login/Didar without Mongo/`fetch`.
4. **No automated test suite** — every refactor is a production bet.
5. **Hidden process singletons** — Didar/Sepidar sync `busy` flags, SQL pool, settings cache: fine on one Node process; **wrong under multi-instance**.
6. **Excel as runtime catalog source** — parsing workbooks on demand is operationally brittle vs a normalized product table.
7. **Middleware doing product work** — `ExposeUser` historically loaded catalog/settings; still a magnet for “just one more global”.
8. **Mixed transaction story** — local Mongo `PurchaseRequest` + remote Didar deal create without a clear saga/idempotency key → partial failures leave inconsistent state.
9. **Permissive CORS + no CSRF + weak login rate limit** (beyond captcha lockout).
10. **Observability gap** — Morgan text logs only; hard to trace webhook → SMS → Didar across time.

### 15.6 Critical / high bugs & correctness gaps

| Severity | Issue | Status on this branch |
|----------|-------|------------------------|
| **Critical** | Didar pre-invoice webhook accepted without shared secret | **Fixed (P0-1)** — still verify secret is set in every deploy |
| **Critical** | Bale webhook URL registered but route missing | **Fixed (P0-2)** — confirm production URL + secret |
| **High** | Spoofable/abusable auth surfaces without IP rate limit | **Open (P1-1)** |
| **High** | CSRF on cookie-authenticated POSTs (SameSite-only) | **Open (P1-3)** |
| **High** | Purchase/Didar partial failure (deal created, local row missing or vice versa) | **Open** — needs idempotent use-case |
| **Medium** | Sync “already running” is **in-memory only** — two app instances can double-sync | **Open** |
| **Medium** | Customer lists capped at ~100 without clear UX that data is truncated | **Open** |
| **Medium** | Expert panel off by default — easy to assume feature is live | Config/product gap |
| **Low–Med** | `services/` unused → onboarding trap (“change the service”, nothing happens) | Process/architecture |

### 15.7 Non-functional requirements — met or not?

| NFR | Met? | AS-IS reality |
|-----|------|---------------|
| **Security — transport headers** | Partial | Helmet/CSP yes; CSRF no; CORS wide; webhook auth improved on branch |
| **Security — abuse resistance** | **No** | No Redis/IP rate limit on `/login`; captcha lockout is session-scoped |
| **Performance — hot path** | Partial | Catalog off most roles (P0-3); Excel + Didar sync still heavy |
| **Performance — initial load** | Partial | SSR is fine for simple pages; grids/finance/catalog paths not budgeted |
| **Concurrency / multi-instance** | **No** | In-process `job.busy`; no distributed lock / lease for sync |
| **Deadlock** | Low risk today | Mostly Mongo document ops + external HTTP; **no heavy DB lock graphs** observed. Risk is **logical deadlock** (waiting on Didar forever), not classic DB deadlock |
| **Locking** | Ad-hoc | Sync busy flag; cache single-flight; **no** row-level lock strategy for payments/purchases |
| **Idempotency** | **Weak** | Webhooks/SMS/purchase retries can double-effect without keys |
| **Scalability (horizontal)** | **Poor** | Sticky assumptions: memory sync state, local disk uploads, Excel files on disk |
| **Reliability / graceful degradation** | Partial | SQL/Didar failures surface as errors; little circuit-breaking |
| **Observability** | **No** | No structured logs, metrics, tracing |
| **Testability** | **No** | No unit/integration gate |
| **Accessibility / UX** | Partial | RTL Persian OK; slow actions sometimes opaque; sidebar collapse/expand was broken (icons-only rail fixed on this branch) |
| **Workflow correctness** | Partial | Happy paths work; failure/compensation paths underspecified (purchase ↔ Didar ↔ SMS) |
| **Server-side pagination** | Partial | Strong on developer grids/logs; inconsistent on customer lists |
| **Deployability** | Partial | systemd scripts; no first-class container story |

### 15.8 Workflow & concurrency (practical picture)

```
Login → session → SSR panel
Customer: catalog/search → cart (client) → submit purchase
         → utils create Didar deal + Mongo PurchaseRequest (+ files)
         → history JSON (paged/capped)
Didar → webhook → (secret) → log → optional SMS
Developer → StartDidarSync (process memory busy) → page loop upsert Mongo
Finance → SQL Server views scoped by owned deals
```

**Concurrency notes:**

- **Single Node process:** sync busy flag prevents overlapping sync of the same kind — OK.
- **Multiple Node processes / replicas:** two syncs can run; webhook handlers are not clearly idempotent; file uploads on local disk do not share.
- **No distributed mutex / DB lease** for sync or payment review.
- **Cache** has in-flight de-dupe (`pending` map) — good against thundering herd on one process only.

### 15.9 Scorecard — AS-IS vs TO-BE readiness

| Dimension | AS-IS score (1–10) | TO-BE bar |
|-----------|-------------------:|----------:|
| Correct happy-path features | 7 | 8+ |
| Security posture | 4 → **5** after P0 | 8 |
| Performance predictability | 4 | 7 |
| Concurrency / multi-instance safety | 2 | 7 |
| Clean Architecture / DIP | 2 | 8 |
| Testability | 1 | 9 |
| UX polish / loading feedback | 5 | 8 |
| Pagination discipline | 5 | 8 |
| Observability | 2 | 7 |
| **Overall readiness for TO-BE “done”** | **~3 / 10** | **8 / 10** |

### 15.10 One-line summary

**AS-IS is an SSR-first Express+EJS monolith with CSR islands, partial server-side pagination, weak multi-instance concurrency, and ~70% of the TO-BE refactor (architecture, DI, tests, remaining NFRs) still ahead — despite P0 webhook/hot-path fixes already landed.**

For the recommended target state and migration path, see **[README-TO-BE.md](./README-TO-BE.md)**.  
For prioritized work items, see **[FIX-BACKLOG.md](./FIX-BACKLOG.md)**.
