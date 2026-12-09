# AS-IS Expert deal workspace

```mermaid
flowchart TD
  S([GET /expert]) --> F{EXPERT_PANEL_ENABLED?}
  F -->|no default| Off([Blocked / unavailable])
  F -->|yes| R[RequireExpert + access check]
  R --> List[List expert deals]
  List --> WS[Open deal workspace]
  WS --> Post[POST updates / documents]
  Post --> Sync[Sync to Didar where needed]
  Sync --> E([Done])
```
