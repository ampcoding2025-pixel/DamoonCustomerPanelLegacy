# AS-IS Bale messenger (partial)

```mermaid
flowchart TD
  subgraph Config
    S1([Developer configures Bale token]) --> Save[Save token in PanelSettings]
    Save --> Reg[RegisterBaleWebhook outbound]
    Reg --> E1([Webhook URL registered at Bale])
  end
  subgraph Inbound["Inbound (expected)"]
    S2([Inbound Bale update]) --> Post[POST /webhooks/bale/:secret]
    Post --> Exists{Route exists?}
    Exists -->|no AS-IS| E404([404 not implemented])
    Exists -->|yes TO-BE| Proc[ProcessBaleWebhookBody]
    Proc --> E3([Would process message])
  end
```
