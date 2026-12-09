# AS-IS (red) → TO-BE (green) flow comparison

Open this file with **Markdown Preview**.

- **Red** = current weak / missing / tightly coupled behaviour (AS-IS debt)  
- **Green** = target behaviour after fixes (TO-BE)  
- Grey boxes = keep as-is (already acceptable)

```mermaid
flowchart TB
  classDef asis fill:#fecaca,stroke:#b91c1c,color:#7f1d1d,stroke-width:2px
  classDef tobe fill:#bbf7d0,stroke:#15803d,color:#14532d,stroke-width:2px
  classDef keep fill:#f3f4f6,stroke:#6b7280,color:#1f2937
  classDef actor fill:#e0e7ff,stroke:#4338ca,color:#312e81

  U([User / External system]):::actor

  %% ── Auth ──
  subgraph AUTH["1. Auth"]
    direction TB
    A1[Login multi-identity Member/Expert/Customer]:::keep
    A2[Login captcha optional via env]:::keep
    A3["AS-IS: no HTTP rate limit on /login"]:::asis
    A4["TO-BE: rate-limit + lockout"]:::tobe
    A3 -.->|P1-1| A4
  end

  %% ── Panel hot path ──
  subgraph PANEL["2. Every authenticated page"]
    direction TB
    P1[ExposeUser + settings + nav]:::keep
    P2["AS-IS: LoadProductCatalog on EVERY authed request"]:::asis
    P3["TO-BE: load catalog only for customer nav / catalog routes"]:::tobe
    P2 -.->|P0-3| P3
  end

  %% ── Purchase ──
  subgraph BUY["3. Purchase request"]
    direction TB
    B1[POST /requests/new + captcha + files]:::keep
    B2[CreatePurchaseRequest → Mongo + Didar deal]:::keep
    B3[clearCart flash after success]:::keep
    B4["AS-IS: orchestration in route + fat utils/purchase-request"]:::asis
    B5["TO-BE: CreatePurchaseRequest use-case + injected ports"]:::tobe
    B4 -.->|P1-2| B5
  end

  %% ── History ──
  subgraph HIST["4. Purchase history"]
    direction TB
    H1[Filter hide تأیید شده / رد شده]:::keep
  end

  %% ── Finance ──
  subgraph FIN["5. Finance / SQL invoices"]
    direction TB
    F1[Scoped SQL invoices by owned deals]:::keep
    F2["AS-IS: SQL adapter called from routes/utils directly"]:::asis
    F3["TO-BE: InvoiceQuery port + adapter"]:::tobe
    F2 -.->|P2-3| F3
  end

  %% ── Payments ──
  subgraph PAY["6. Payments"]
    direction TB
    Y1[Customer submit → developer review]:::keep
  end

  %% ── Didar sync ──
  subgraph SYNC["7. Developer Didar sync"]
    direction TB
    S1[POST sync → page API → upsert Mongo]:::keep
    S2["AS-IS: god module utils/didar.ts"]:::asis
    S3["TO-BE: DidarGateway + SyncDidarCollection service"]:::tobe
    S2 -.->|P2-1| S3
  end

  %% ── Didar webhook ──
  subgraph WHD["8. Didar pre-invoice webhook"]
    direction TB
    D1[POST /webhooks/didar/pre-invoice]:::keep
    D2["AS-IS: authOk=true always — no secret"]:::asis
    D3["TO-BE: require DIDAR_WEBHOOK_SECRET → 401 if bad"]:::tobe
    D4[Process → optional Ghasedak SMS + WebhookLog]:::keep
    D2 -.->|P0-1| D3
    D3 --> D4
  end

  %% ── Bale ──
  subgraph BALE["9. Bale messenger"]
    direction TB
    L1[Save token + RegisterBaleWebhook URL]:::keep
    L2["AS-IS: inbound POST /webhooks/bale/:secret MISSING → 404"]:::asis
    L3["TO-BE: mounted route + VerifyBaleWebhookSecret + ProcessBaleWebhookBody"]:::tobe
    L2 -.->|P0-2| L3
  end

  %% ── SMS / Settings ──
  subgraph OPS["10. SMS / Settings / Expert"]
    direction TB
    O1[SMS admin + PanelSettings]:::keep
    O2[Expert panel feature-flagged]:::keep
    O3["AS-IS: cors open / no CSRF"]:::asis
    O4["TO-BE: prod CORS allowlist + CSRF on forms"]:::tobe
    O3 -.->|P1-1 / P1-3| O4
  end

  U --> AUTH
  U --> PANEL
  U --> BUY
  U --> HIST
  U --> FIN
  U --> PAY
  U --> SYNC
  U --> WHD
  U --> BALE
  U --> OPS
```

## Legend

| Color | Meaning |
|-------|---------|
| Red | AS-IS problem — change required |
| Green | TO-BE target after fix |
| Grey | Acceptable AS-IS behaviour to keep |
| Dashed arrow | Backlog ID (P0 / P1 / P2) |

## Priority order (start here)

1. **P0-1** Didar webhook secret (red → green in section 8)  
2. **P0-2** Bale inbound route (section 9)  
3. **P0-3** Catalog off `ExposeUser` (section 2)  
4. Then P1 / P2 from [FIX-BACKLOG.md](../../FIX-BACKLOG.md)
