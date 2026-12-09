<!-- Project overview and local setup instructions. -->
# Damoon Customer Panel

Proprietary customer club and CRM panel built exclusively for **Damoon Company**.

> This software is **not free**, not open source, and not licensed for public use.
> Copyright (c) 2026 Damoon Company. All rights reserved. See [LICENSE](LICENSE).

[![License: Proprietary](https://img.shields.io/badge/license-Proprietary-red.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D22-339933.svg)](https://nodejs.org)

For project handover, start with the [Persian developer guide](docs/HANDOVER.md)
and the [architecture map](docs/ARCHITECTURE.md).

Holistic architecture audit (senior review):

- [AS-IS report](docs/README-AS-IS.md) — requirements, stack, coupling, Clean Architecture / SOLID / DI findings
- [TO-BE report](docs/README-TO-BE.md) — target hexagonal monolith, DI strategy, migration roadmap
- [AS-IS BPMN flows](docs/bpmn/as-is/) — open `.bpmn` XML in [bpmn.io](https://demo.bpmn.io/)
- [AS-IS Mermaid charts](docs/bpmn/as-is/mermaid/) — preview `ALL-FLOWS.md` in the IDE
- [AS-IS → TO-BE Mermaid (red/green)](docs/bpmn/as-is/mermaid/AS-IS-TO-BE-COMPARE.md)
- [Fix backlog (priority / why / result)](docs/FIX-BACKLOG.md)

## What it is

Damoon Customer Panel is an internal web application for Damoon staff and
authorized customers. It provides:

- A branded dashboard with role-based navigation
- Customer login, registration (when enabled), and account settings
- Customer purchase requests sent to Didar as deals
- Developer consoles for Didar users, companies, customers, and products
- MongoDB-backed sessions and local customer credentials
- Latest company news from [damoon-co.com](https://www.damoon-co.com)

## Stack

| Layer | Technology |
| ----- | ---------- |
| Runtime | Node.js 22+ |
| Server | Express, TypeScript, EJS |
| Data | MongoDB, Mongoose |
| Auth | express-session + connect-mongo |
| UI | Tailwind CSS, AG Grid (developer tables) |
| CRM | Didar API (`https://app.didar.me/api`) |

## Requirements

- Node.js 22 or newer (development verified on Node.js 24)
- npm
- MongoDB (local or Atlas)

## Setup

```bash
git clone https://github.com/ahmadreza-log/damoon-customer-panel.git
cd damoon-customer-panel
npm ci
```

Copy the environment template and edit values:

```bash
# Windows PowerShell
Copy-Item .env.example .env

# macOS / Linux
cp .env.example .env
```

Required environment variables are documented in [`.env.example`](.env.example).
At minimum set:

- `MONGODB_URI`
- `SESSION_SECRET`
- `DEVELOPER_USERNAME`
- `DEVELOPER_EMAIL`
- `DEVELOPER_PASSWORD` (at least 8 characters)

The Didar API key is stored in developer settings at runtime. Do not put it in
git or in public issues.

## Scripts

| Command | Description |
| ------- | ----------- |
| `npm run dev` | Watch CSS, client bundles, and the Express server |
| `npm run build` | Build browser assets, bundle the server, and copy EJS templates |
| `npm start` | Run the compiled server after building |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run js:build` | Bundle browser scripts with esbuild |
| `npm run css:build` | Compile Tailwind CSS |

Development URL: [http://localhost:3000](http://localhost:3000)

Unauthenticated visitors are redirected to `/login`.

## Project layout

```
src/
  app.ts              Express app (Helmet, session, routes)
  server.ts           Process entry: MongoDB, seed, listen
  config/             App config and navigation
  db/                 Connection, seed, migrations
  middleware/         Auth, errors, 404
  models/             Mongoose schemas
  routes/             Pages and JSON APIs
  services/           Domain service entry points
  helpers/            Shared HTTP, error and data helpers
  views/              EJS templates
  client/             Browser TypeScript / React grid
  utils/              Didar sync, news, panel helpers
public/               Built CSS/JS and static assets
products/             Excel catalog read at runtime
docs/                 Handover, architecture and operations
deploy/               Linux systemd service and installer
```

## Roles

| Role | Access |
| ---- | ------ |
| Developer | Full panel, Didar sync, users, companies, customers, products, settings |
| Member | Dashboard and account surfaces |
| Customer | Dashboard, purchase requests, news, account |
| Expert | Expert dashboard and deals when enabled |

## Security

- Never commit `.env` or API keys
- Report vulnerabilities privately using [SECURITY.md](SECURITY.md)
- See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for expected behavior

## Support

Internal Damoon support only. See [SUPPORT.md](SUPPORT.md).

## Contributing

Public contributions are not accepted. Authorized Damoon staff should read
[CONTRIBUTING.md](CONTRIBUTING.md).

## License

Copyright (c) 2026 Damoon Company. All rights reserved.

This project is proprietary commercial software. You may not copy, distribute,
sublicense, or use it except as permitted by Damoon in writing.

See [LICENSE](LICENSE) and [NOTICE](NOTICE).
