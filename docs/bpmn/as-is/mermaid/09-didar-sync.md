# AS-IS Developer Didar sync

```mermaid
flowchart TD
  S([POST /developer/*/sync]) --> D[RequireDeveloper]
  D --> K[Load Didar API key]
  K --> Page[Page Didar API]
  Page --> Upsert[Upsert Mongo didar-*]
  Upsert --> More{More pages?}
  More -->|yes| Page
  More -->|no| Hook[Post-sync hooks]
  Hook --> Flash[Flash success/error]
  Flash --> E([Redirect grid page])
```
