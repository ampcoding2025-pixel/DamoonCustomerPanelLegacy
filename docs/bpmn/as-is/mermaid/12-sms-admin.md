# AS-IS SMS settings & test send

```mermaid
flowchart TD
  S([Developer SMS pages]) --> UI[View/edit SMS settings]
  UI --> Save[POST save settings]
  UI --> Test[POST test send]
  Save --> Flash([Flash result])
  Test --> API[Ghasedak API + SmsLog]
  API --> Flash
```
