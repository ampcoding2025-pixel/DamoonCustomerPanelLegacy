# سند معماری سطح بالا (HLD) — باشگاه مشتریان دامون

**Damoon Customer Club Panel — High-Level Design**  
**Version:** 2.1 · **Date:** 2026-12-09  
**Audience:** Product / Engineering management  
**Framing:** Greenfield architecture from business needs & user stories

> Interactive zoom/drag maps: [`HLD-Damoon-Customer-Club.html`](./HLD-Damoon-Customer-Club.html) (FA) · [`HLD-Damoon-Customer-Club.en.html`](./HLD-Damoon-Customer-Club.en.html) (EN)

---

## 0. Executive summary

Build **Damoon Customer Club** as a Persian RTL, permission-driven web panel integrated with CRM (Didar), finance SQL, SMS, and Bale.

| Decision | Proposal |
|----------|----------|
| Architecture style | Modular monolith + **Ports & Adapters** + **Bounded Contexts** |
| Access model | **Dynamic RBAC** — roles & permissions are configurable, not a fixed 4-role enum |
| Recommended stack | **React+TS (front)** · **NestJS (back)** · **PostgreSQL + Redis** · **SQL Server (finance read)** · **S3** · **BullMQ** |

Roles are **examples of capability needs**, not hardcoded system constants. Admins must be able to define roles with different access levels.

---

## 1. Business need & scope

Damoon needs a digital customer club that enables self-service purchase follow-up, finance visibility, internal ops on deals, CRM sync, and messaging — with RTL UX and clear security.

**In scope:** web panel, auth + dynamic RBAC, catalog, purchase, history, finance, payments, CRM sync, webhooks, messaging, integration settings.  
**Out of scope (now):** native mobile, LLM assistant, mandatory microservices day-one.

---

## 2. Access model & user stories

### Dynamic RBAC (required)

```
User → Role(s) → Permission(s) → menus / APIs / use-case commands
```

- Roles and permissions are **data**, editable in admin UI without redeploying core code.  
- UI hides unauthorized items; **server AuthZ** still enforces every command/query.  
- The groups below are **story catalysts** (capability examples), not “we must ship exactly these four roles.”

### Example capability group — external sales user (e.g. customer)
- **US-C1** Login & dashboard  
- **US-C2** Catalog search + cart (paginated)  
- **US-C3** Submit purchase (CRM deal + local record + files; cart clears)  
- **US-C4** Own history / proforma (no silent truncation)  
- **US-C5** Own finance + submit payment evidence  
- **US-C6** Profile (delivery/invoice fields)

### Example — internal sales ops
- **US-E1** Work assigned deals / deal workspace (permission-gated)

### Example — internal general club user
- **US-M1** Access only menus/tools granted by role

### Example — technical / integration admin
- **US-D1** CRM sync with progress (non-blocking)  
- **US-D2** Manage integration secrets without redeploy  
- **US-D3** Webhook/SMS logs  
- **US-D4** Review payments (specific permission)  
- **US-D5** Create/edit roles & permissions and see immediate effect on nav/API  

---

## 3. Functional requirements

| ID | Requirement |
|----|-------------|
| FR-01 | Authentication + **dynamic RBAC** (definable roles/permissions) |
| FR-02 | Searchable catalog + cart + purchase with attachments |
| FR-03 | Reliable CRM deal creation with local purchase record |
| FR-04 | History / proforma / status for authorized users |
| FR-05 | Finance views scoped by ownership |
| FR-06 | Payment submit + staff review |
| FR-07 | CRM sync & admin browse |
| FR-08 | Authenticated business webhooks |
| FR-09 | SMS / Bale messaging |
| FR-10 | Persian RTL UI driven by permissions |

---

## 4. Non-functional requirements

Security (RBAC, webhook secrets, CSRF/equivalent, rate-limit, audit) · Performance (p95 budgets) · Server-side pagination · Multi-instance concurrency · Reliability/compensation · Observability · Testability behind ports · Maintainability (no god modules).

---

## 5. Target architecture

### Style
Modular monolith + hexagonal (ports & adapters); extract services later if needed.

### Dependency rule
```
Experience (UI / BFF)
        ↓
Application Use Cases
        ↓
Domain Policies
        ↑
Adapters → CRM · Finance SQL · Messaging · DB · Files
```

### Bounded Contexts

| Context | Responsibility |
|---------|----------------|
| Identity & Access | Login, session/token, **dynamic RBAC**, panel gates |
| Catalog | Products, search, cart reads |
| Purchase | Create request, files, history, status |
| Finance | Invoices/balances with ownership |
| Payments | Evidence + review |
| CRM Sync | Mirrors + sync jobs |
| Messaging | SMS/chat + inbound webhooks |
| Admin | Integration settings, role/permission admin, audit |

Figures: [`assets/hld-layers-architecture.jpg`](./assets/hld-layers-architecture.jpg) · [`assets/hld-system-context.jpg`](./assets/hld-system-context.jpg)

---

## 6. Integration contracts

| External | Contract |
|----------|----------|
| Didar CRM | DealWriter + Sync/Query ports |
| Finance SQL | Read-only port; ownership in application |
| SMS / Bale | Send port + authenticated idempotent inbound webhooks |
| Files | Shared durable object store |

---

## 7. Security & access

- `User → Role → Permission` on commands, resources, menu items  
- Roles/levels configurable; **not** frozen to a fixed role list  
- AuthZ at use-case boundary  
- Webhooks without secret must not mutate state or send SMS  
- Login rate-limit + captcha policy; CSRF (or equivalent) for cookie POSTs  

---

## 8. Data, consistency & jobs

Strong consistency inside local aggregates · eventual + compensation for CRM dual-write · sync job with **distributed lease** · runtime catalog from normalized store · file import via ingestion only.

---

## 9. UX

RTL Persian · navigation from permissions · progress for long ops · no silent list truncation · SPA front on recommended stack (BFF/SSR optional later).

---

## 10. Recommended technology stack

Chosen for a B2B RTL panel + HTTP CRM + SQL finance + background sync + hexagonal modular monolith.

| Layer | Recommendation | Why it fits |
|-------|----------------|-------------|
| **Frontend** | **React 19 + TypeScript + Vite**, React Router, TanStack Query, Tailwind (RTL), TanStack Table / AG Grid | Mature admin-panel ecosystem; clear API boundary; strong data grids |
| **Backend** | **NestJS (Node.js) + TypeScript**, one Nest module per Context, built-in DI, OpenAPI | Maps cleanly to Ports/Adapters & RBAC; same language as front; solid for webhooks |
| **App DB** | **PostgreSQL** | Transactions, ownership constraints, pagination, role/permission model |
| **Finance read** | **SQL Server** via Finance Port | Keep org finance source; read-only integration |
| **Cache / session / locks** | **Redis** | Sessions, rate-limit, catalog cache, sync leases across instances |
| **Jobs** | **BullMQ** on Redis | CRM sync & SMS out of the HTTP request path |
| **Files** | **S3-compatible** (MinIO/cloud) | Shared attachments for multi-instance |
| **Auth style** | Redis-backed session *(or* JWT access+refresh via ADR*)* | Both support dynamic RBAC; cookie session is common for panels with CSRF |
| **Observability** | JSON logs + OpenTelemetry + health probes | Trace webhook→SMS; dependency health |
| **CI/CD** | GitHub Actions (or org equivalent): lint + unit + build + migrate | Gate core use cases |

**Credible alternative:** ASP.NET Core (+ React or Blazor) if the organization standardizes on Microsoft — **keep the same Context/Port architecture**; only adapters change.

---

## 11. Delivery phases

| Phase | Business outcome | Architecture outcome |
|-------|------------------|----------------------|
| 1 Identity & RBAC | Login + definable roles/permissions + shell | Identity Context + dynamic RBAC |
| 2 Catalog & purchase | Authorized users submit requests | Catalog + Purchase + CRM write + saga |
| 3 Finance & payments | Balances + payment review | Finance + Payments |
| 4 Sync & messaging | Sync + webhook/SMS logs | CRM Sync job + Messaging + audit |
| 5 Hardening | Ops UX + NFR gates | Permission-gated ops + observability + CI |

---

## 12. Architecture acceptance criteria

1. Purchase / finance / sync stories demoable  
2. **New role + permission** works without core redeploy and affects menu + API  
3. Forged webhooks cannot change state or send SMS  
4. Two app instances without double-sync  
5. Create-purchase use case green in CI with fakes  
6. User A never sees User B finance data  
7. No core module mixes external HTTP + UI mapping + persistence  

---

## 13. Ask to management

Approve: scope, **dynamic RBAC**, recommended stack in §10, and Phases 1–2 as MVP.

This HLD defines what Damoon Customer Club **should be**: configurable access, clear Contexts, and a practical stack suited to the product — not a frozen copy of any existing role list.
