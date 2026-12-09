# AS-IS Developer settings

```mermaid
flowchart LR
  S([GET /developer/settings]) --> D[RequireDeveloper]
  D --> UI[Edit Didar/Bale/Sepidar/registration/debug]
  UI --> Post[POST save handlers]
  Post --> Persist[Persist PanelSettings + clear cache]
  Persist --> E([Redirect with flash])
```
