# AS-IS Customer payment + developer review

```mermaid
flowchart TB
  subgraph Customer
    S1([Customer submits payment]) --> T1[Validate + save CustomerPayment]
    T1 --> E1([Pending review])
  end
  subgraph Developer
    S2([Developer /developer/payments]) --> T2[Review payment list]
    T2 --> T3[POST approve/reject]
    T3 --> T4[Update status + flash]
    T4 --> E2([Visible to customer])
  end
  E1 -.-> S2
```
