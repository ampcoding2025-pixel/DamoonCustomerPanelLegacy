# Damoon Customer Club — Architecture

## Folder layout

```
src/
├── types/          # Shared TypeScript types (bale, didar, purchase, user, common)
├── helpers/        # Pure utilities (HTTP body parsing, records, errors)
├── services/       # Domain business logic entry points
│   ├── didar/      # CRM sync, notes, HTTP client
│   ├── bale/       # Bale bot, webhook, messaging
│   └── purchase/   # Purchase requests, files, catalog
├── models/         # Mongoose schemas
├── routes/
│   ├── helpers/    # Shared route response helpers
│   ├── modules/    # Feature routers (auth, purchase, expert, developer, …)
│   ├── pages.ts    # Thin aggregator mounting all modules
│   ├── api.ts
│   └── webhooks.ts
├── middleware/     # Express middleware (PascalCase exports)
├── config/         # Environment and navigation
├── client/         # Browser bundles (esbuild)
├── db/             # Mongo connection, seed, migrate
└── utils/          # Implementation details (import via services/ in new code)
```

## Naming conventions (project-wide)

| Kind | Style | Example |
|------|--------|---------|
| **Classes** | PascalCase | `HttpError`, `BaleApiError` |
| **Types / interfaces** | PascalCase | `SessionUser`, `DidarSyncKind` |
| **Exported functions** | PascalCase | `CreatePurchaseRequest`, `RequireAuth` |
| **Variables** | single word, lowercase | `payload`, `query`, `key`, `error` |
| **Constants** | UPPER_SNAKE_CASE | `DIDAR_API_BASE` |
| **Files** | kebab-case or dot suffix | `auth.routes.ts`, `ActivityService.ts` |

## Import aliases

In `tsconfig.json`:

- `@/types/*` → `src/types/*`
- `@/helpers/*` → `src/helpers/*`
- `@/services/*` → `src/services/*`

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
| `purchase.routes.ts` | `/purchase-requests/*` |
| `account.routes.ts` | account, invoices |
| `expert.routes.ts` | expert panel, deals |
| `developer.routes.ts` | Didar grids (members, companies, …) |
| `settings.routes.ts` | developer settings |
| `bale.routes.ts` | Bale messenger |

## Comments

Use **English** comments in server and client TypeScript. Explain non-obvious business rules and external API behaviour — avoid narrating obvious syntax.

## Onboarding checklist for new developers

1. Read this file and skim `src/types/index.ts`.
2. Trace a purchase request: `purchase.routes.ts` → `PurchaseService` → `utils/purchase-request.ts`.
3. Trace Bale webhook: `webhooks.ts` → `BaleService` → `utils/bale.ts`.
4. Run `npm run dev` and `npm run typecheck` before committing.
