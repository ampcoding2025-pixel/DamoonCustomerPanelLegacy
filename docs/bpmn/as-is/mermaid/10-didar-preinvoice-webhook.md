# AS-IS Didar pre-invoice webhook → SMS

```mermaid
flowchart TD
  S([POST /webhooks/didar/pre-invoice]) --> P[Parse body + external id]
  P --> Proc[ProcessDidarPreInvoiceWebhook]
  Proc --> O{Outcome?}
  O -->|process + SMS| SMS[Send Ghasedak SMS]
  O -->|skip/fail| Log[RecordWebhookLog]
  SMS --> Log
  Log --> OK([200 JSON ok])
  Log --> Skip([200 skipped])
  Log --> Fail([500 failed])
  note1[AS-IS: authOk logged true without signature check]
  S -.-> note1
```
