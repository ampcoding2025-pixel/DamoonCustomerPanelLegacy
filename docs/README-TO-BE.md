# TO-BE Architecture & Target State

**Product:** Damoon Customer Club (باشگاه مشتریان دامون)  
**Repository:** `customer`  
**Branch context:** `MaryamAlipoor`  
**Reviewer stance:** Senior full-stack / software architect  
**Date:** 2026-12-09  

This document describes the **recommended target architecture** — requirements framing, layered stack, Clean Architecture / ports-and-adapters shape, DI strategy, SOLID compliance goals, and a pragmatic migration path from the AS-IS system.

Baseline audit: [README-AS-IS.md](./README-AS-IS.md).

---

## 1. Executive target

Keep the **modular monolith** (do not split into microservices yet). Evolve it into a **ports-and-adapters (hexagonal) monolith** with:

1. **Real application services** (use cases) that do not import Express or Mongoose.
2. **Ports (interfaces)** for Didar, SQL invoices, SMS, Bale, file storage, catalog, clock, and config secrets.
3. **Adapters** that implement those ports (Mongo, mssql, Didar HTTP, disk, etc.).
4. A single **composition root** (`server` / `app` bootstrap) that wires concrete adapters via **constructor injection** (lightweight DI — container optional).
5. **Thin route controllers** that map HTTP ↔ use-case DTOs only.
6. Automated **unit tests** for use cases and **contract tests** for adapters.

### Target scores (vs AS-IS)

| Benefit of loose coupling | AS-IS | TO-BE target |
|---------------------------|------:|-------------:|
| Maintainability | 3 | **8** |
| Interception | 4 | **8** |
| Extensibility | 3 | **8** |
| Testability | 2 | **9** |
| Independent parallel development | 3 | **8** |
| Overall loose coupling | 3 | **8** |

---

## 2. Functional requirements (TO-BE product contract)

Preserve all AS-IS capabilities; close gaps; make behaviour explicit as product requirements.

### 2.1 Must remain

- Role-based panel: developer / member / customer / expert (feature-flagged).
- Auth: login, register (flag), logout, session, captcha policy by surface.
- Catalog browse/search; purchase request create + attachments; history/proforma flows.
- Didar sync + mirrored browse for developers.
- Customer finance / SQL invoices scoped to authorized deals.
- Customer payments + developer review.
- Settings for Didar / Bale / SMS / Sepidar / registration.
- Webhook logging and SMS delivery for pre-invoice events.
- Persian RTL UX.

### 2.2 Must fix / complete

| ID | Requirement |
|----|-------------|
| FR-SEC-01 | Authenticate Didar webhooks (shared secret or signature); reject unauthorized callbacks. |
| FR-BALE-01 | Expose `POST /webhooks/bale/:secret` that verifies secret and processes updates. |
| FR-OBS-01 | Structured request/use-case logs with correlation id. |
| FR-SEC-02 | Production CORS allowlist; CSRF strategy for cookie-authenticated POSTs; rate limit login/webhooks. |
| FR-PERF-01 | Catalog not loaded on every authenticated request; load on demand or via short TTL cache with explicit invalidation. |

### 2.3 Should add (quality)

| ID | Requirement |
|----|-------------|
| FR-QA-01 | Unit tests for purchase create, login identity resolution, invoice authorization scope. |
| FR-QA-02 | Adapter contract tests for Didar HTTP and SQL invoice queries (recorded fixtures). |
| FR-OPS-01 | `/api/health` extended with dependency probes (Mongo, optional SQL) without leaking secrets. |

---

## 3. Non-functional requirements (TO-BE)

| NFR | Target |
|-----|--------|
| Security | Authenticated webhooks; tightened CORS; CSRF or double-submit for forms; rate limits; no weak session secret in prod |
| Reliability | Idempotent webhook handlers; clear retry semantics; graceful degradation when SQL/Didar unavailable |
| Performance | p95 HTML dashboard under agreed budget without full catalog scan on each request |
| Observability | JSON logs; webhook/SMS audit retained; optional metrics counters for sync/webhook failures |
| Testability | Core use cases runnable without Mongo/Didar (in-memory fakes) |
| Maintainability | No file > ~400–500 LOC without split justification; one primary reason to change per module |
| Deployability | Keep Node 22 monolith; add container optional; CI = typecheck + unit tests + build |

---

## 4. User stories (TO-BE — same personas, stronger acceptance)

Stories stay role-based as in AS-IS, with explicit acceptance criteria examples:

- **Purchase request:** Given an authenticated customer with cart items, when they submit a valid request, then a Didar deal and local purchase record exist, cart clears, and history shows the new open request (not already closed/approved/rejected).
- **Invoice privacy:** Given customer A, when they open invoice APIs/pages, then only invoices for deals they own are returned.
- **Webhook safety:** Given a callback without valid secret, when posted to Didar/Bale webhook endpoints, then the system returns 401/403 and does not send SMS or mutate business state.
- **Developer sync:** Given a valid Didar API key, when sync runs, then mirrored collections update and UI grids reflect counts without blocking unrelated HTTP workers indefinitely (job/queue or bounded background task — phase 2).

---

## 5. Target technical stack by layer

Stack technologies can stay largely the same; **boundaries** change.

### 5.1 Presentation

| Keep | Change |
|------|--------|
| EJS + Tailwind + esbuild client | Controllers pass **view models** from use cases, not raw mongoose docs |
| React AG Grid | Talk only to **query APIs** shaped as DTOs |

### 5.2 Interface adapters (HTTP)

| Keep | Change |
|------|--------|
| Express route modules | Thin: parse → call use case → map result/error |
| Middleware auth | AuthZ checks identity only; **no catalog preload** |

### 5.3 Application (use cases)

**New first-class layer** under e.g. `src/application/` (or make `src/services/` real):

Examples:

- `CreatePurchaseRequest`
- `ListPurchaseHistoryForCustomer`
- `SyncDidarCollection`
- `ProcessDidarPreInvoice`
- `SubmitCustomerPayment`
- `ReviewCustomerPayment`
- `AuthenticateUser`

Rules:

- Depend on **ports** only.
- No Express `Request`/`Response`.
- No Mongoose models.
- Return DTOs / Result types.

### 5.4 Domain

| Keep | Change |
|------|--------|
| `types/` contracts | Promote pure domain types/entities without mongoose |
| Status label rules, authorization of deal ownership | Move out of fat utils into domain services/policies |

### 5.5 Infrastructure (adapters)

| Adapter | Implements port |
|---------|-----------------|
| `MongoPurchaseRequestRepository` | `PurchaseRequestRepository` |
| `DidarApiClient` (evolve `DidarHttp`) | `DidarGateway` |
| `SqlInvoiceQuery` | `InvoiceQuery` |
| `DiskPurchaseFileStore` | `FileStore` |
| `GhasedakSmsSender` | `SmsSender` |
| `BaleApiClient` | `BaleGateway` |
| `MongoSettingsStore` | `SettingsStore` |
| `BcryptPasswordHasher` | `PasswordHasher` |

### 5.6 Composition root

`server.ts` / `createApp(deps)`:

- Construct adapters once.
- Inject into use cases.
- Inject use cases into route factories: `CreatePurchaseRoutes({ createPurchaseRequest, ... })`.

DI options (pick one):

1. **Manual composition** (recommended start) — explicit, no framework magic.
2. **Lightweight container** (tsyringe) later if graph grows painful.

---

## 6. Target architecture diagram

```
                     ┌──────────────────────┐
                     │   EJS / Client JS    │
                     └──────────┬───────────┘
                                │ DTO / ViewModel
                     ┌──────────▼───────────┐
                     │  HTTP Controllers    │  (Express adapters)
                     │  Auth middleware     │
                     └──────────┬───────────┘
                                │ commands/queries
                     ┌──────────▼───────────┐
                     │   Application        │  use cases
                     │   (services real)    │
                     └──────────┬───────────┘
                                │ ports (interfaces)
              ┌─────────────────┼─────────────────┐
              ▼                 ▼                 ▼
        ┌──────────┐     ┌──────────┐     ┌────────────┐
        │ Mongo    │     │ Didar    │     │ SQL / SMS  │
        │ repos    │     │ gateway  │     │ Bale/Files │
        └──────────┘     └──────────┘     └────────────┘
```

**Dependency rule:** arrows point **inward** toward application/domain. Frameworks stay at the edges.

---

## 7. Clean Architecture — TO-BE compliance checklist

| Rule | TO-BE practice |
|------|----------------|
| Domain has no framework imports | Entities/policies in pure TS |
| Use cases depend on interfaces | `IDidarGateway`, `IPurchaseRepo`, … |
| Controllers depend on use cases | Not on mongoose |
| Infrastructure implements interfaces | Adapters in `src/infrastructure/` |
| Composition at edge only | `createApp(deps)` / bootstrap |
| UI does not contain business rules | Status/filter rules in domain/application |

This is **Clean Architecture / Hexagonal applied to a monolith** — not microservices.

---

## 8. SOLID — TO-BE expectations

| Principle | Target practice |
|-----------|-----------------|
| **SRP** | Split `didar.ts` into sync / query / deal-commands; split purchase into create / history / proforma; thin routers |
| **OCP** | New notification channel = new `Notifier` adapter; register in composition root without editing purchase core |
| **LSP** | Adapters honour port contracts (documented + tested) |
| **ISP** | Small ports (`DealWriter` ≠ `DidarFullSync`) instead of importing 50 exports |
| **DIP** | Use cases receive ports via constructors; never `import { DidarCustomer } from models` inside use cases |

---

## 9. Dependency Injection — TO-BE

### 9.1 Why DI here

DI exists to enable loose coupling benefits:

| Benefit | How DI delivers it in TO-BE |
|---------|-----------------------------|
| **Maintainability** | Change Mongo schema adapter without rewriting purchase policy |
| **Interception** | Decorate `DidarGateway` with logging/metrics/retry without touching use cases |
| **Extensibility** | Swap fake Didar in demos; add second SMS provider behind same port |
| **Testability** | Inject in-memory repos; assert use-case outcomes in ms |
| **Parallel development** | Frontend/HTTP person, domain person, Didar adapter person work against stable interfaces |

### 9.2 Recommended DI style (phase 1)

```ts
// composition root (illustrative)
const didar = new DidarHttpGateway(settings);
const purchases = new MongoPurchaseRepository();
const files = new DiskFileStore(config.uploadRoot);

const createPurchaseRequest = new CreatePurchaseRequest({
  didar,
  purchases,
  files,
  clock: systemClock,
});

app.use(CreateCustomerRoutes({ createPurchaseRequest, /* ... */ }));
```

### 9.3 Anti-patterns to retire

- Route files importing mongoose models for business flows.
- God `utils` modules calling `fetch` + `Model.find` + formatting together.
- Hidden `GetX()` singletons inside deep modules (settings may remain a store adapter, but injected).

---

## 10. Target folder layout

Align names with existing `docs/ARCHITECTURE.md`, but make folders **real**:

```
src/
  domain/                 # pure types, policies, errors
  application/            # use cases + ports (interfaces)
  infrastructure/         # mongo, sql, didar, bale, sms, files, cache
  interface/              # http (routes, middleware), views remain sibling or under interface/http
    http/
      routes/
      middleware/
  client/                 # browser bundles (unchanged role)
  config/                 # env mapping only
  composition/            # wiregraph / createApp(deps)
```

Migration note: physical moves can be gradual (`utils/didar.ts` → split into application + infrastructure) to avoid a big-bang rewrite.

---

## 11. Migration roadmap (pragmatic)

### Phase 0 — Stabilize (1–3 days)

- Wire Bale webhook route + auth.
- Authenticate Didar webhook.
- Disable catalog preload in `ExposeUser`; load where needed.
- Document ports for the hottest flows (purchase create, login, pre-invoice).

### Phase 1 — Strangler on purchase + auth (1–2 weeks)

- Introduce ports + use cases for purchase create/history and login.
- Keep old utils as adapter internals temporarily.
- Add unit tests for those use cases.
- Route modules call use cases only for those paths.

### Phase 2 — Didar & developer console (2–4 weeks)

- Split `didar.ts` into gateway + sync service + query service.
- Developer routes become controllers over queries/commands.
- Add logging decorator on `DidarGateway`.

### Phase 3 — Remaining integrations

- SMS, Bale, SQL invoices, payments, settings behind ports.
- Delete unused re-export façades or make them the only public API.

### Phase 4 — Hardening

- CSRF/rate-limit/CORS production profile.
- CI: typecheck + unit tests + build.
- Optional containerization.

**Rule:** every PR that touches a fat util should leave it **smaller** or extract a port — no new god-module growth.

---

## 12. Testing strategy (TO-BE)

| Layer | Test type | Example |
|-------|-----------|---------|
| Domain policies | Unit | Deal status visibility filter |
| Use cases | Unit w/ fakes | Create purchase with fake Didar + repo |
| Adapters | Contract / integration | Didar HTTP against recorded fixtures; SQL against test DB or docker |
| HTTP | Smoke | `/api/health`, login happy path |

Definition of done for refactors: **behaviour preserved + at least one automated test** for the extracted use case.

---

## 13. Interception examples (TO-BE)

Once ports exist, cross-cutting becomes decoration — not copy-paste:

- `LoggingDidarGateway implements DidarGateway`
- `RetryingDidarGateway`
- `MetricsSmsSender`
- Authorization decorators on sensitive commands (`ReviewPayment`)

This is the maintainable form of AOP without a heavy framework.

---

## 14. What we explicitly will not do (yet)

- Split into microservices (premature; team/process cost high).
- Rewrite all EJS to SPA.
- Introduce event sourcing.
- Big-bang rewrite of all utils in one PR.

TO-BE is an **evolutionary architecture**: same product, stronger boundaries.

---

## 15. Success metrics

| Metric | Signal we reached TO-BE |
|--------|-------------------------|
| Coupling | New feature touches ≤ 3 layers with stable ports |
| Files | Top 5 utils each reduced ≥ 40% or split |
| Tests | Core purchase/auth/webhook paths covered by unit tests |
| DI | Route factories receive dependencies; no new direct model imports in routes for those flows |
| Ops | Bale + Didar webhooks authenticated and monitored |
| Perf | Authenticated non-catalog pages do not load full catalog |

---

## 16. Bottom line (TO-BE)

Stay a **modular monolith**, but make it **hexagonal**:

- Controllers thin  
- Use cases own business rules  
- Ports define integration contracts  
- Adapters implement I/O  
- Composition root performs DI  

That is how Damoon Customer Club gains the practical benefits of loose coupling — **maintainability, interception, extensibility, testability, and independent parallel development** — without discarding the working product.

Start from the AS-IS gaps (webhook auth, Bale route, `ExposeUser` catalog cost), then strangler-migrate purchase and Didar first.
