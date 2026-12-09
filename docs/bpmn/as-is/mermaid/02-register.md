# AS-IS Member registration

```mermaid
flowchart LR
  S([GET/POST /register]) --> R[Check registrationEnabled]
  R --> A{Allowed?}
  A -->|no| D([Redirect login disabled])
  A -->|yes| V[Validate captcha + fields]
  V --> OK{Valid?}
  OK -->|no| Err([Show register error])
  OK -->|yes| C[Create Member bcrypt]
  C --> Done([Flash OK → /login])
```
