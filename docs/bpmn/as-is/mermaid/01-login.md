# AS-IS Login (multi-identity)

```mermaid
flowchart TD
  S([GET/POST /login]) --> P[Parse login id + password]
  P --> L{Auth locked?}
  L -->|yes| E429([429 lockout UI])
  L -->|no| C{Login captcha on?}
  C -->|enabled| Cap[ConsumeCaptcha]
  Cap --> COK{Captcha OK?}
  COK -->|fail| ECap([400 captcha error])
  COK -->|ok| FM[Find Member email/username/mobile]
  C -->|disabled| FM
  FM --> M{Member found?}
  M -->|yes| MP[Verify bcrypt + active]
  MP --> MOK{Password OK?}
  MOK -->|ok| SM[Session = SerializeMember]
  SM --> H([Redirect /])
  MOK -->|fail| FAIL([401 invalid credentials])
  M -->|no| FE[FindExpertsForLogin]
  FE --> EX{Expert match?}
  EX -->|yes| EE{EXPERT_PANEL_ENABLED?}
  EE -->|no| EOff([403 panel off])
  EE -->|yes| SE[Session = SerializeExpert]
  SE --> HE([Redirect /expert])
  EX -->|no| FC[FindCustomersForLogin]
  FC --> CU{Customer match?}
  CU -->|yes| SC[Session = SerializeCustomer]
  SC --> HC([Redirect / customer UI])
  CU -->|no| FAIL
```
