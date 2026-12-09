# AS-IS Customer finance & SQL invoices

```mermaid
flowchart TD
  S([GET /finance or invoices]) --> A[RequireCustomer]
  A --> D[Resolve owned Didar deal IDs]
  D --> SQL[LoadSqlInvoices mssql]
  SQL --> OK{SQL OK?}
  OK -->|error| Flag[Set invoiceError flag]
  OK -->|ok| Ins[LoadCustomerInsights]
  Flag --> Ins
  Ins --> UI[Render finance / invoice detail]
  UI --> E([Done])
```
