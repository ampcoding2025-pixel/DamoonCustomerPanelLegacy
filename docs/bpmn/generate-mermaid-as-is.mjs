/**
 * Generates AS-IS Mermaid flowchart markdown for Damoon Customer Club.
 * Preview in Cursor / VS Code Markdown preview, or GitHub.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "as-is", "mermaid");

const charts = [
  {
    file: "00-overview.md",
    title: "AS-IS Overview",
    mermaid: `flowchart TB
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
  H --> Z`,
  },
  {
    file: "01-login.md",
    title: "AS-IS Login (multi-identity)",
    mermaid: `flowchart TD
  S([GET/POST /login]) --> P[Parse login id + password]
  P --> L{Auth locked?}
  L -->|yes| E429([429 lockout UI])
  L -->|no| C{Login captcha on?}
  C -->|enabled| Cap[ConsumeCaptcha]
  Cap --> COK{Captcha OK?}
  COK -->|fail| ECap([400 captcha error])
  COK -->|ok| FM[Find Member email/username/mobile]
  C -->|disabled| FM
  FM --> M{Member found?}
  M -->|yes| MP[Verify bcrypt + active]
  MP --> MOK{Password OK?}
  MOK -->|ok| SM[Session = SerializeMember]
  SM --> H([Redirect /])
  MOK -->|fail| FAIL([401 invalid credentials])
  M -->|no| FE[FindExpertsForLogin]
  FE --> EX{Expert match?}
  EX -->|yes| EE{EXPERT_PANEL_ENABLED?}
  EE -->|no| EOff([403 panel off])
  EE -->|yes| SE[Session = SerializeExpert]
  SE --> HE([Redirect /expert])
  EX -->|no| FC[FindCustomersForLogin]
  FC --> CU{Customer match?}
  CU -->|yes| SC[Session = SerializeCustomer]
  SC --> HC([Redirect / customer UI])
  CU -->|no| FAIL`,
  },
  {
    file: "02-register.md",
    title: "AS-IS Member registration",
    mermaid: `flowchart LR
  S([GET/POST /register]) --> R[Check registrationEnabled]
  R --> A{Allowed?}
  A -->|no| D([Redirect login disabled])
  A -->|yes| V[Validate captcha + fields]
  V --> OK{Valid?}
  OK -->|no| Err([Show register error])
  OK -->|yes| C[Create Member bcrypt]
  C --> Done([Flash OK → /login])`,
  },
  {
    file: "03-panel-home.md",
    title: "AS-IS Authenticated home routing",
    mermaid: `flowchart TD
  S([GET /]) --> X[ExposeUser session refresh]
  X --> A{Authenticated?}
  A -->|no| L([Redirect /login])
  A -->|yes| R{Role?}
  R -->|customer| CD[Customer dashboard]
  R -->|expert| EH[Expert home / redirect]
  R -->|member/dev| MP[Member/Developer panel]
  CD --> E([Render EJS])
  EH --> E
  MP --> E`,
  },
  {
    file: "04-catalog.md",
    title: "AS-IS Product catalog browse/search",
    mermaid: `flowchart LR
  S([GET /products or search]) --> A[Require auth/customer]
  A --> L[LoadProductCatalog]
  L --> F[Filter/search + Didar match]
  F --> R[Render catalog / JSON]
  R --> C[Client cart add localStorage]
  C --> E([Done])`,
  },
  {
    file: "05-purchase-request.md",
    title: "AS-IS Create purchase request",
    mermaid: `flowchart TD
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
  Flash --> Done([Redirect /requests])`,
  },
  {
    file: "06-purchase-history.md",
    title: "AS-IS Purchase history listing",
    mermaid: `flowchart TD
  S([GET /requests or history API]) --> A[RequireCustomer]
  A --> L[ListPurchaseRequests]
  L --> F[Filter by DealStatusLabel]
  F --> G{Approved or Rejected?}
  G -->|yes| H[Hide row]
  G -->|no| K[Keep row]
  H --> P[Paginate + format]
  K --> P
  P --> E([Render history])`,
  },
  {
    file: "07-finance-invoices.md",
    title: "AS-IS Customer finance & SQL invoices",
    mermaid: `flowchart TD
  S([GET /finance or invoices]) --> A[RequireCustomer]
  A --> D[Resolve owned Didar deal IDs]
  D --> SQL[LoadSqlInvoices mssql]
  SQL --> OK{SQL OK?}
  OK -->|error| Flag[Set invoiceError flag]
  OK -->|ok| Ins[LoadCustomerInsights]
  Flag --> Ins
  Ins --> UI[Render finance / invoice detail]
  UI --> E([Done])`,
  },
  {
    file: "08-payments.md",
    title: "AS-IS Customer payment + developer review",
    mermaid: `flowchart TB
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
  E1 -.-> S2`,
  },
  {
    file: "09-didar-sync.md",
    title: "AS-IS Developer Didar sync",
    mermaid: `flowchart TD
  S([POST /developer/*/sync]) --> D[RequireDeveloper]
  D --> K[Load Didar API key]
  K --> Page[Page Didar API]
  Page --> Upsert[Upsert Mongo didar-*]
  Upsert --> More{More pages?}
  More -->|yes| Page
  More -->|no| Hook[Post-sync hooks]
  Hook --> Flash[Flash success/error]
  Flash --> E([Redirect grid page])`,
  },
  {
    file: "10-didar-preinvoice-webhook.md",
    title: "AS-IS Didar pre-invoice webhook → SMS",
    mermaid: `flowchart TD
  S([POST /webhooks/didar/pre-invoice]) --> P[Parse body + external id]
  P --> Proc[ProcessDidarPreInvoiceWebhook]
  Proc --> O{Outcome?}
  O -->|process + SMS| SMS[Send Ghasedak SMS]
  O -->|skip/fail| Log[RecordWebhookLog]
  SMS --> Log
  Log --> OK([200 JSON ok])
  Log --> Skip([200 skipped])
  Log --> Fail([500 failed])
  note1[AS-IS: authOk logged true without signature check]
  S -.-> note1`,
  },
  {
    file: "11-bale-messaging.md",
    title: "AS-IS Bale messenger (partial)",
    mermaid: `flowchart TD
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
  end`,
  },
  {
    file: "12-sms-admin.md",
    title: "AS-IS SMS settings & test send",
    mermaid: `flowchart TD
  S([Developer SMS pages]) --> UI[View/edit SMS settings]
  UI --> Save[POST save settings]
  UI --> Test[POST test send]
  Save --> Flash([Flash result])
  Test --> API[Ghasedak API + SmsLog]
  API --> Flash`,
  },
  {
    file: "13-developer-settings.md",
    title: "AS-IS Developer settings",
    mermaid: `flowchart LR
  S([GET /developer/settings]) --> D[RequireDeveloper]
  D --> UI[Edit Didar/Bale/Sepidar/registration/debug]
  UI --> Post[POST save handlers]
  Post --> Persist[Persist PanelSettings + clear cache]
  Persist --> E([Redirect with flash])`,
  },
  {
    file: "14-expert-deals.md",
    title: "AS-IS Expert deal workspace",
    mermaid: `flowchart TD
  S([GET /expert]) --> F{EXPERT_PANEL_ENABLED?}
  F -->|no default| Off([Blocked / unavailable])
  F -->|yes| R[RequireExpert + access check]
  R --> List[List expert deals]
  List --> WS[Open deal workspace]
  WS --> Post[POST updates / documents]
  Post --> Sync[Sync to Didar where needed]
  Sync --> E([Done])`,
  },
  {
    file: "15-account.md",
    title: "AS-IS Account settings",
    mermaid: `flowchart TD
  S([GET /account]) --> A[RequireAuth]
  A --> UI[View/edit profile or password]
  UI --> Post[POST account update]
  Post --> R{Customer role?}
  R -->|customer profile| Didar[UpdateDidarPersonProfile]
  R -->|member/dev password| Pwd[Update Member password hash]
  Didar --> E([Flash + redirect])
  Pwd --> E`,
  },
];

fs.mkdirSync(outDir, { recursive: true });

const index = [
  "# AS-IS Mermaid flowcharts",
  "",
  "Open any `.md` file and use **Markdown Preview** in Cursor/VS Code to see the diagrams.",
  "",
  "Matching BPMN XML (bpmn.io): [../](../)",
  "",
  "| File | Flow |",
  "|------|------|",
];

for (const c of charts) {
  const body = `# ${c.title}

\`\`\`mermaid
${c.mermaid}
\`\`\`
`;
  fs.writeFileSync(path.join(outDir, c.file), body, "utf8");
  index.push(`| [\`${c.file}\`](./${c.file}) | ${c.title} |`);
}

index.push("");
fs.writeFileSync(path.join(outDir, "README.md"), index.join("\n"), "utf8");

// Combined single file for easy scrolling
const all = [
  "# AS-IS Mermaid — all flows",
  "",
  "Preview this file in Markdown Preview to see every AS-IS flowchart.",
  "",
];
for (const c of charts) {
  all.push(`## ${c.title}`, "", "```mermaid", c.mermaid, "```", "");
}
fs.writeFileSync(path.join(outDir, "ALL-FLOWS.md"), all.join("\n"), "utf8");

console.log(`Wrote ${charts.length} mermaid md files + ALL-FLOWS.md to ${outDir}`);
