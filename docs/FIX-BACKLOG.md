# Prioritized fix backlog (MaryamAlipoor)

Each item: **why** we change it, and **result** after the fix.  
Maps to [README-AS-IS](./README-AS-IS.md) / [README-TO-BE](./README-TO-BE.md).  
Visual map: [bpmn/as-is/mermaid/AS-IS-TO-BE-COMPARE.md](./bpmn/as-is/mermaid/AS-IS-TO-BE-COMPARE.md).

---

## P0 — Security & hot-path (do first)

| ID | Task | Why change | Result |
|----|------|------------|--------|
| **P0-1** | Authenticate Didar pre-invoice webhook | AS-IS logs `authOk: true` with no secret → anyone who knows the URL can trigger SMS / fake events | Only callers with `DIDAR_WEBHOOK_SECRET` succeed; spoofed POSTs get **401** and audit `authOk: false` |
| **P0-2** | Mount Bale inbound webhook | `RegisterBaleWebhook` points to `/webhooks/bale/:secret` but **no route** exists → inbound messaging is dead | Bale updates hit Express, secret verified, `ProcessBaleWebhookBody` runs + webhook log |
| **P0-3** | Stop loading full product catalog in `ExposeUser` | Every authenticated request calls `LoadProductCatalog()` (Excel-heavy) even for developer pages | Catalog loaded only for **customer** nav; other roles get empty categories → lower latency |

---

## P1 — Hardening & first strangler

| ID | Task | Why change | Result |
|----|------|------------|--------|
| **P1-1** | Rate-limit `/login` + tighten CORS in production | No rate limit beyond captcha lockout; `cors()` is wide open | Brute-force harder; browsers only talk from allowlisted origins in prod |
| **P1-2** | Extract `CreatePurchaseRequest` use-case + port | Fat `utils/purchase-request` + route orchestration; hard to test | Thin route → injectable use case → maintainability / testability (TO-BE Phase 1) |
| **P1-3** | CSRF or double-submit for cookie POSTs | SameSite-only is weak against some CSRF patterns | State-changing forms reject forged cross-site posts |

---

## P2 — Architecture (coupling)

| ID | Task | Why change | Result |
|----|------|------------|--------|
| **P2-1** | Split `utils/didar.ts` into gateway / sync / queries | God module (~53KB); merge conflicts; DIP violation | Parallel work on sync vs query; decorate gateway for logging |
| **P2-2** | Make `services/` the real API (stop route→utils) | Façade re-exports unused → false layering | Clear application boundary |
| **P2-3** | Ports for SMS / SQL invoices / files | Concrete `fetch`/mssql/disk in domain paths | Swap fakes in tests; interception decorators |
| **P2-4** | Unit tests for purchase, login, webhook auth | No automated safety net | Refactors without silent regressions |

---

## P3 — Product / ops polish

| ID | Task | Why change | Result |
|----|------|------------|--------|
| **P3-1** | Structured logging + correlation id | Morgan-only → hard to debug webhook/SMS | Searchable logs across request lifecycle |
| **P3-2** | CI: typecheck + build + unit tests | CI is thin | Broken builds caught before merge |
| **P3-3** | Background Didar sync job (optional) | Sync can block HTTP for a long time | UI stays responsive |

---

## Current sprint focus

| ID | Status |
|----|--------|
| Docs: backlog + red/green Mermaid | Done |
| **P0-1** Didar webhook secret | Done (`DIDAR_WEBHOOK_SECRET`, 401 on bad secret) |
| **P0-2** Bale inbound route | Done (`POST /webhooks/bale/:secret`) |
| **P0-3** Catalog off `ExposeUser` hot path | Done (customer role only) |
| Next | **P1-1** rate-limit login + CORS |
