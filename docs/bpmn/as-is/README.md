# AS-IS BPMN diagrams (bpmn.io)

Open any `.bpmn` file in [bpmn.io](https://demo.bpmn.io/) (File → Open) or Camunda Modeler.

**Mermaid preview (in IDE):** [mermaid/](./mermaid/) — open `ALL-FLOWS.md` or any `0x-*.md` with Markdown Preview.

Generated from the Damoon Customer Club codebase (`customer` / MaryamAlipoor).

| File | Flow |
|------|------|
| [`01-login.bpmn`](./01-login.bpmn) | AS-IS Login (multi-identity) |
| [`02-register.bpmn`](./02-register.bpmn) | AS-IS Member registration |
| [`03-panel-home.bpmn`](./03-panel-home.bpmn) | AS-IS Authenticated home routing |
| [`04-catalog.bpmn`](./04-catalog.bpmn) | AS-IS Product catalog browse/search |
| [`05-purchase-request.bpmn`](./05-purchase-request.bpmn) | AS-IS Create purchase request |
| [`06-purchase-history.bpmn`](./06-purchase-history.bpmn) | AS-IS Purchase history listing |
| [`07-finance-invoices.bpmn`](./07-finance-invoices.bpmn) | AS-IS Customer finance & SQL invoices |
| [`08-payments.bpmn`](./08-payments.bpmn) | AS-IS Customer payment report + developer review |
| [`09-didar-sync.bpmn`](./09-didar-sync.bpmn) | AS-IS Developer Didar sync |
| [`10-didar-preinvoice-webhook.bpmn`](./10-didar-preinvoice-webhook.bpmn) | AS-IS Didar pre-invoice webhook → SMS |
| [`11-bale-messaging.bpmn`](./11-bale-messaging.bpmn) | AS-IS Bale messenger (partial) |
| [`12-sms-admin.bpmn`](./12-sms-admin.bpmn) | AS-IS SMS settings & test send |
| [`13-developer-settings.bpmn`](./13-developer-settings.bpmn) | AS-IS Developer settings |
| [`14-expert-deals.bpmn`](./14-expert-deals.bpmn) | AS-IS Expert deal workspace (feature-flagged) |
| [`15-account.bpmn`](./15-account.bpmn) | AS-IS Account settings |
| [`00-overview.bpmn`](./00-overview.bpmn) | AS-IS Damoon Customer Club — flow map overview |

## Notes

- Diagrams are **AS-IS** (implemented behaviour), including known gaps (e.g. Bale inbound webhook).
- `isExecutable="false"` — documentation models, not engine deployables.
- Regenerate: `node docs/bpmn/generate-as-is.mjs`
