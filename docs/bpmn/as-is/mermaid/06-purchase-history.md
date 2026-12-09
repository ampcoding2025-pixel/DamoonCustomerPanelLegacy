# AS-IS Purchase history listing

```mermaid
flowchart TD
  S([GET /requests or history API]) --> A[RequireCustomer]
  A --> L[ListPurchaseRequests]
  L --> F[Filter by DealStatusLabel]
  F --> G{Approved or Rejected?}
  G -->|yes| H[Hide row]
  G -->|no| K[Keep row]
  H --> P[Paginate + format]
  K --> P
  P --> E([Render history])
```
