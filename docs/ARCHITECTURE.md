<!-- Maps the application layers and integrations for maintainers. -->
# Damoon Customer Club — Architecture

Holistic reviews: [AS-IS](./README-AS-IS.md) · [TO-BE](./README-TO-BE.md)

## Folder layout

```
src/
├── types/          # Shared TypeScript types (bale, didar, purchase, user, common)
├── helpers/        # Pure utilities (HTTP body parsing, records, errors)
├── services/       # Domain business logic entry points
│   ├── didar/      # CRM notes and HTTP client
│   ├── bale/       # Bale bot, webhook, messaging
│   └── purchase/   # Purchase requests, files, catalog
├── models/         # Mongoose schemas
├── routes/
│   ├── helpers/    # Shared responses, request handling and sync orchestration
│   ├── modules/    # Feature routers (auth, purchase, expert, developer, …)
│   ├── pages.ts    # Thin aggregator mounting all modules
│   ├── api.ts
│   └── webhooks.ts
├── middleware/     # Express middleware (PascalCase exports)
├── config/         # Environment and navigation
├── client/         # Browser bundles (esbuild)
├── db/             # Mongo and SQL Server connections, seed and migrations
├── views/          # EJS pages and shared partials
├── styles/         # Tailwind source
└── utils/          # Existing feature implementations and integrations
```

## Naming conventions (project-wide)

| Kind | Style | Example |
|------|--------|---------|
| **Classes** | PascalCase | `HttpError`, `BaleApiError` |
| **Types / interfaces** | PascalCase | `SessionUser`, `DidarSyncKind` |
| **Exported functions** | PascalCase | `CreatePurchaseRequest`, `RequireAuth` |
| **Variables** | single word, lowercase | `payload`, `query`, `key`, `error` |
| **Constants** | UPPER_SNAKE_CASE | `DIDAR_API_BASE` |
| **Files** | kebab-case or dot suffix | `auth.routes.ts`, `activity-service.ts` |

## Import aliases

In `tsconfig.json`:

- `@/*` → `src/*`

Server (`tsx`) resolves these paths. Client bundles use relative imports.

## Where to add new code

| Need | Location |
|------|----------|
| New shared type | `src/types/<domain>.ts` → export from `types/index.ts` |
| Small pure helper | `src/helpers/` |
| Business logic | `src/services/<domain>/` |
| HTTP route | `src/routes/modules/<feature>.routes.ts` → mount in `pages.ts` |
| DB schema | `src/models/` |

## Route modules

| Module | Paths |
|--------|-------|
| `auth.routes.ts` | login, register, logout, captcha |
| `panel.routes.ts` | dashboard, notifications, news |
| `catalog.routes.ts` | product catalog and search |
| `purchase.routes.ts` | `/purchase-requests/*` |
| `customer.routes.ts` | customer requests, invoices, proformas and finance |
| `account.routes.ts` | account settings and legacy account routes |
| `expert.routes.ts` | expert panel, deals |
| `developer.routes.ts` | Didar grids (members, companies, …) |
| `settings.routes.ts` | developer settings |
| `bale.routes.ts` | Bale messenger |
| `docs.routes.ts` | `/developer/docs` |
| `payments.routes.ts`, `sms.routes.ts`, `webhook-logs.routes.ts` | developer operations |

## Comments

Use **English** comments in server and client TypeScript. Explain non-obvious business rules and external API behaviour — avoid narrating obvious syntax.

## Onboarding checklist for new developers

1. Read this file and skim `src/types/index.ts`.
2. Trace customer requests from `routes/modules/customer.routes.ts` to `utils/purchase-request.ts`. For the purchase module, start at `routes/modules/purchase.routes.ts` and `services/purchase/purchase-service.ts`.
3. Trace the Didar pre-invoice callback from `routes/webhooks.ts` to `utils/didar-pre-invoice-webhook.ts`. The Bale callback is in `routes/modules/bale.routes.ts`.
4. Follow the [handover guide](HANDOVER.md) to start the application and open the dependency graph.
