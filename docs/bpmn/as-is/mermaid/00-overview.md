# AS-IS Overview

```mermaid
flowchart TB
  S([User / System event]) --> G{Flow family}
  G --> A[Auth 01-02]
  G --> B[Panel / Catalog 03-04]
  G --> C[Purchase 05-06]
  G --> D[Finance / Payments 07-08]
  G --> E[Didar sync / webhook 09-10]
  G --> F[Bale / SMS / Settings 11-13]
  G --> H[Expert / Account 14-15]
  A --> Z([See detailed Mermaid / BPMN])
  B --> Z
  C --> Z
  D --> Z
  E --> Z
  F --> Z
  H --> Z
```
