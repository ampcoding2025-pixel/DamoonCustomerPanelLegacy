# AS-IS Account settings

```mermaid
flowchart TD
  S([GET /account]) --> A[RequireAuth]
  A --> UI[View/edit profile or password]
  UI --> Post[POST account update]
  Post --> R{Customer role?}
  R -->|customer profile| Didar[UpdateDidarPersonProfile]
  R -->|member/dev password| Pwd[Update Member password hash]
  Didar --> E([Flash + redirect])
  Pwd --> E
```
