# AS-IS Create purchase request

```mermaid
flowchart TD
  S([Customer opens /requests/new]) --> U[Fill items / files / note + captcha]
  U --> P[POST /requests/new]
  P --> Cap[ConsumeCaptcha]
  Cap --> OK{Captcha/input OK?}
  OK -->|no| Err([Error flash → /requests/new])
  OK -->|yes| Parse[Parse items + store uploads]
  Parse --> Create[CreatePurchaseRequest]
  Create --> Mongo[Save Mongo PurchaseRequest]
  Mongo --> Didar[SaveDidarDeal CRM]
  Didar --> Flash[Flash OK + clearCart flag]
  Flash --> Done([Redirect /requests])
```
