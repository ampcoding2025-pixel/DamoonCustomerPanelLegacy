# AS-IS Product catalog browse/search

```mermaid
flowchart LR
  S([GET /products or search]) --> A[Require auth/customer]
  A --> L[LoadProductCatalog]
  L --> F[Filter/search + Didar match]
  F --> R[Render catalog / JSON]
  R --> C[Client cart add localStorage]
  C --> E([Done])
```
