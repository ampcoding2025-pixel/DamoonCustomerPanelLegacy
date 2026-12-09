# AS-IS Authenticated home routing

```mermaid
flowchart TD
  S([GET /]) --> X[ExposeUser session refresh]
  X --> A{Authenticated?}
  A -->|no| L([Redirect /login])
  A -->|yes| R{Role?}
  R -->|customer| CD[Customer dashboard]
  R -->|expert| EH[Expert home / redirect]
  R -->|member/dev| MP[Member/Developer panel]
  CD --> E([Render EJS])
  EH --> E
  MP --> E
```
