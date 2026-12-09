/**
 * Generates AS-IS BPMN 2.0 XML diagrams for Damoon Customer Club.
 * Open any *.bpmn file at https://demo.bpmn.io or bpmn.io / Camunda Modeler.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "as-is");

const W = 120;
const H = 80;
const GW = 50;
const GH = 50;
const SX = 36;
const SY = 36;
const GAP_X = 180;
const ROW_Y = 200;

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layout(nodes, startX = 160, startY = 140) {
  let x = startX;
  let y = startY;
  const placed = [];
  for (const n of nodes) {
    if (n.break) {
      x = startX;
      y += ROW_Y;
      continue;
    }
    const isGw = n.type === "exclusiveGateway" || n.type === "parallelGateway";
    const isEvent = n.type === "startEvent" || n.type === "endEvent" || n.type === "intermediateThrowEvent";
    const w = isGw ? GW : isEvent ? SX : W;
    const h = isGw ? GH : isEvent ? SY : H;
    placed.push({ ...n, x: n.x ?? x, y: n.y ?? y, w, h });
    x += GAP_X;
  }
  return placed;
}

function waypoint(x1, y1, x2, y2) {
  return [
    { x: x1, y: y1 },
    { x: x2, y: y2 },
  ];
}

function buildBpmn({ processId, processName, documentation, nodes, flows }) {
  const placed = layout(nodes);
  const byId = Object.fromEntries(placed.map((n) => [n.id, n]));

  const nodeXml = placed
    .map((n) => {
      const name = n.name ? ` name="${esc(n.name)}"` : "";
      const docs = n.docs
        ? `\n      <bpmn:documentation>${esc(n.docs)}</bpmn:documentation>`
        : "";
      if (n.type === "startEvent") {
        return `    <bpmn:startEvent id="${n.id}"${name}>${docs}\n    </bpmn:startEvent>`;
      }
      if (n.type === "endEvent") {
        return `    <bpmn:endEvent id="${n.id}"${name}>${docs}\n    </bpmn:endEvent>`;
      }
      if (n.type === "exclusiveGateway") {
        return `    <bpmn:exclusiveGateway id="${n.id}"${name} gatewayDirection="Diverging">${docs}\n    </bpmn:exclusiveGateway>`;
      }
      if (n.type === "parallelGateway") {
        return `    <bpmn:parallelGateway id="${n.id}"${name}>${docs}\n    </bpmn:parallelGateway>`;
      }
      if (n.type === "intermediateThrowEvent") {
        return `    <bpmn:intermediateThrowEvent id="${n.id}"${name}>${docs}\n    </bpmn:intermediateThrowEvent>`;
      }
      // default user/service/script task → task
      const tag =
        n.type === "userTask"
          ? "userTask"
          : n.type === "serviceTask"
            ? "serviceTask"
            : n.type === "scriptTask"
              ? "scriptTask"
              : "task";
      return `    <bpmn:${tag} id="${n.id}"${name}>${docs}\n    </bpmn:${tag}>`;
    })
    .join("\n");

  const flowXml = flows
    .map((f) => {
      const name = f.name ? ` name="${esc(f.name)}"` : "";
      return `    <bpmn:sequenceFlow id="${f.id}"${name} sourceRef="${f.from}" targetRef="${f.to}" />`;
    })
    .join("\n");

  // wire incoming/outgoing via sequenceFlow only (bpmn.io accepts flows alone)

  const shapeXml = placed
    .map((n) => {
      const isGw = n.type === "exclusiveGateway" || n.type === "parallelGateway";
      return `      <bpmndi:BPMNShape id="${n.id}_di" bpmnElement="${n.id}"${isGw ? ' isMarkerVisible="true"' : ""}>
        <dc:Bounds x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" />
        ${n.name ? `<bpmndi:BPMNLabel />` : ""}
      </bpmndi:BPMNShape>`;
    })
    .join("\n");

  const edgeXml = flows
    .map((f) => {
      const a = byId[f.from];
      const b = byId[f.to];
      if (!a || !b) return "";
      const x1 = a.x + a.w;
      const y1 = a.y + a.h / 2;
      const x2 = b.x;
      const y2 = b.y + b.h / 2;
      // if different rows, route with elbow
      let points;
      if (Math.abs(y1 - y2) > 40) {
        const mid = Math.round((x1 + x2) / 2);
        points = [
          { x: x1, y: y1 },
          { x: mid, y: y1 },
          { x: mid, y: y2 },
          { x: x2, y: y2 },
        ];
      } else {
        points = waypoint(x1, y1, x2, y2);
      }
      const wp = points.map((p) => `        <di:waypoint x="${p.x}" y="${p.y}" />`).join("\n");
      return `      <bpmndi:BPMNEdge id="${f.id}_di" bpmnElement="${f.id}">
${wp}
      </bpmndi:BPMNEdge>`;
    })
    .join("\n");

  const docBlock = documentation
    ? `\n    <bpmn:documentation>${esc(documentation)}</bpmn:documentation>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  id="Definitions_${processId}"
  targetNamespace="http://damoon.local/bpmn/as-is"
  exporter="Damoon AS-IS generator"
  exporterVersion="1.0">
  <bpmn:process id="${processId}" name="${esc(processName)}" isExecutable="false">${docBlock}
${nodeXml}
${flowXml}
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_${processId}">
    <bpmndi:BPMNPlane id="BPMNPlane_${processId}" bpmnElement="${processId}">
${shapeXml}
${edgeXml}
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
}

const diagrams = [];

function add(file, def) {
  diagrams.push({ file, def });
}

// ─── 01 Login ───────────────────────────────────────────────
add("01-login.bpmn", {
  processId: "Process_AsIs_Login",
  processName: "AS-IS Login (multi-identity)",
  documentation:
    "Source: src/routes/modules/auth.routes.ts, middleware/auth.ts, utils/customer-access.ts, utils/expert-access.ts, utils/captcha.ts",
  nodes: [
    { id: "Start_Login", type: "startEvent", name: "GET/POST /login" },
    { id: "Task_ParseId", type: "serviceTask", name: "Parse login id + password" },
    { id: "Gw_Locked", type: "exclusiveGateway", name: "Auth locked?" },
    { id: "End_Locked", type: "endEvent", name: "429 lockout UI" },
    { id: "Gw_Captcha", type: "exclusiveGateway", name: "Login captcha on?" },
    { id: "Task_Captcha", type: "serviceTask", name: "ConsumeCaptcha" },
    { id: "Gw_CaptchaOk", type: "exclusiveGateway", name: "Captcha OK?" },
    { id: "End_CaptchaFail", type: "endEvent", name: "400 captcha error" },
    { id: "break1", break: true },
    { id: "Task_FindMember", type: "serviceTask", name: "Find Member (email/username/mobile)" },
    { id: "Gw_Member", type: "exclusiveGateway", name: "Member found?" },
    { id: "Task_MemberPwd", type: "serviceTask", name: "Verify bcrypt + active" },
    { id: "Gw_MemberOk", type: "exclusiveGateway", name: "Password OK?" },
    { id: "Task_SessionMember", type: "serviceTask", name: "Session = SerializeMember" },
    { id: "End_Home", type: "endEvent", name: "Redirect /" },
    { id: "break2", break: true },
    { id: "Task_FindExpert", type: "serviceTask", name: "FindExpertsForLogin" },
    { id: "Gw_Expert", type: "exclusiveGateway", name: "Expert match?" },
    { id: "Gw_ExpertEnabled", type: "exclusiveGateway", name: "EXPERT_PANEL_ENABLED?" },
    { id: "End_ExpertOff", type: "endEvent", name: "403 panel off" },
    { id: "Task_SessionExpert", type: "serviceTask", name: "Session = SerializeExpert" },
    { id: "End_Expert", type: "endEvent", name: "Redirect /expert" },
    { id: "break3", break: true },
    { id: "Task_FindCustomer", type: "serviceTask", name: "FindCustomersForLogin" },
    { id: "Gw_Customer", type: "exclusiveGateway", name: "Customer match?" },
    { id: "Task_SessionCustomer", type: "serviceTask", name: "Session = SerializeCustomer" },
    { id: "End_Customer", type: "endEvent", name: "Redirect / (customer UI)" },
    { id: "End_Fail", type: "endEvent", name: "401 invalid credentials" },
  ],
  flows: [
    { id: "f1", from: "Start_Login", to: "Task_ParseId" },
    { id: "f2", from: "Task_ParseId", to: "Gw_Locked" },
    { id: "f3", from: "Gw_Locked", to: "End_Locked", name: "yes" },
    { id: "f4", from: "Gw_Locked", to: "Gw_Captcha", name: "no" },
    { id: "f5", from: "Gw_Captcha", to: "Task_Captcha", name: "enabled" },
    { id: "f6", from: "Gw_Captcha", to: "Task_FindMember", name: "disabled" },
    { id: "f7", from: "Task_Captcha", to: "Gw_CaptchaOk" },
    { id: "f8", from: "Gw_CaptchaOk", to: "End_CaptchaFail", name: "fail" },
    { id: "f9", from: "Gw_CaptchaOk", to: "Task_FindMember", name: "ok" },
    { id: "f10", from: "Task_FindMember", to: "Gw_Member" },
    { id: "f11", from: "Gw_Member", to: "Task_MemberPwd", name: "yes" },
    { id: "f12", from: "Gw_Member", to: "Task_FindExpert", name: "no" },
    { id: "f13", from: "Task_MemberPwd", to: "Gw_MemberOk" },
    { id: "f14", from: "Gw_MemberOk", to: "Task_SessionMember", name: "ok" },
    { id: "f15", from: "Gw_MemberOk", to: "End_Fail", name: "fail" },
    { id: "f16", from: "Task_SessionMember", to: "End_Home" },
    { id: "f17", from: "Task_FindExpert", to: "Gw_Expert" },
    { id: "f18", from: "Gw_Expert", to: "Gw_ExpertEnabled", name: "yes" },
    { id: "f19", from: "Gw_Expert", to: "Task_FindCustomer", name: "no" },
    { id: "f20", from: "Gw_ExpertEnabled", to: "End_ExpertOff", name: "no" },
    { id: "f21", from: "Gw_ExpertEnabled", to: "Task_SessionExpert", name: "yes" },
    { id: "f22", from: "Task_SessionExpert", to: "End_Expert" },
    { id: "f23", from: "Task_FindCustomer", to: "Gw_Customer" },
    { id: "f24", from: "Gw_Customer", to: "Task_SessionCustomer", name: "yes" },
    { id: "f25", from: "Gw_Customer", to: "End_Fail", name: "no" },
    { id: "f26", from: "Task_SessionCustomer", to: "End_Customer" },
  ],
});

// ─── 02 Register ────────────────────────────────────────────
add("02-register.bpmn", {
  processId: "Process_AsIs_Register",
  processName: "AS-IS Member registration",
  documentation: "Source: auth.routes.ts POST /register; IsRegistrationEnabled; Member.create",
  nodes: [
    { id: "S", type: "startEvent", name: "GET/POST /register" },
    { id: "T1", type: "serviceTask", name: "Check registrationEnabled" },
    { id: "G1", type: "exclusiveGateway", name: "Allowed?" },
    { id: "E1", type: "endEvent", name: "Redirect login (disabled)" },
    { id: "T2", type: "serviceTask", name: "Validate captcha + fields" },
    { id: "G2", type: "exclusiveGateway", name: "Valid?" },
    { id: "E2", type: "endEvent", name: "Show register error" },
    { id: "T3", type: "serviceTask", name: "Create Member (bcrypt)" },
    { id: "E3", type: "endEvent", name: "Flash OK → /login" },
  ],
  flows: [
    { id: "a1", from: "S", to: "T1" },
    { id: "a2", from: "T1", to: "G1" },
    { id: "a3", from: "G1", to: "E1", name: "no" },
    { id: "a4", from: "G1", to: "T2", name: "yes" },
    { id: "a5", from: "T2", to: "G2" },
    { id: "a6", from: "G2", to: "E2", name: "no" },
    { id: "a7", from: "G2", to: "T3", name: "yes" },
    { id: "a8", from: "T3", to: "E3" },
  ],
});

// ─── 03 Panel home ──────────────────────────────────────────
add("03-panel-home.bpmn", {
  processId: "Process_AsIs_PanelHome",
  processName: "AS-IS Authenticated home routing",
  documentation: "Source: panel.routes.ts; ExposeUser in middleware/auth.ts loads settings/nav/catalog",
  nodes: [
    { id: "S", type: "startEvent", name: "GET /" },
    { id: "T0", type: "serviceTask", name: "ExposeUser (session refresh)" },
    { id: "G1", type: "exclusiveGateway", name: "Authenticated?" },
    { id: "E0", type: "endEvent", name: "Redirect /login" },
    { id: "G2", type: "exclusiveGateway", name: "Role?" },
    { id: "TCust", type: "userTask", name: "Customer dashboard" },
    { id: "TExp", type: "userTask", name: "Expert home / redirect" },
    { id: "TMem", type: "userTask", name: "Member/Developer panel" },
    { id: "E1", type: "endEvent", name: "Render EJS" },
  ],
  flows: [
    { id: "b1", from: "S", to: "T0" },
    { id: "b2", from: "T0", to: "G1" },
    { id: "b3", from: "G1", to: "E0", name: "no" },
    { id: "b4", from: "G1", to: "G2", name: "yes" },
    { id: "b5", from: "G2", to: "TCust", name: "customer" },
    { id: "b6", from: "G2", to: "TExp", name: "expert" },
    { id: "b7", from: "G2", to: "TMem", name: "member/dev" },
    { id: "b8", from: "TCust", to: "E1" },
    { id: "b9", from: "TExp", to: "E1" },
    { id: "b10", from: "TMem", to: "E1" },
  ],
});

// ─── 04 Catalog ─────────────────────────────────────────────
add("04-catalog.bpmn", {
  processId: "Process_AsIs_Catalog",
  processName: "AS-IS Product catalog browse/search",
  documentation: "Source: catalog.routes.ts; utils/product-catalog.ts; client catalog-grid",
  nodes: [
    { id: "S", type: "startEvent", name: "GET /products or /products/search" },
    { id: "T1", type: "serviceTask", name: "RequireCustomer (or auth)" },
    { id: "T2", type: "serviceTask", name: "LoadProductCatalog()" },
    { id: "T3", type: "serviceTask", name: "Filter/search + Didar match" },
    { id: "T4", type: "userTask", name: "Render catalog / JSON results" },
    { id: "T5", type: "userTask", name: "Client cart add (localStorage)" },
    { id: "E", type: "endEvent", name: "Done" },
  ],
  flows: [
    { id: "c1", from: "S", to: "T1" },
    { id: "c2", from: "T1", to: "T2" },
    { id: "c3", from: "T2", to: "T3" },
    { id: "c4", from: "T3", to: "T4" },
    { id: "c5", from: "T4", to: "T5" },
    { id: "c6", from: "T5", to: "E" },
  ],
});

// ─── 05 Purchase request ────────────────────────────────────
add("05-purchase-request.bpmn", {
  processId: "Process_AsIs_PurchaseRequest",
  processName: "AS-IS Create purchase request",
  documentation:
    "Source: customer.routes.ts POST /requests/new; utils/purchase-request.ts CreatePurchaseRequest; purchase-files; Didar SaveDidarDeal; cart clearCart flash",
  nodes: [
    { id: "S", type: "startEvent", name: "Customer opens /requests/new" },
    { id: "T1", type: "userTask", name: "Fill items / files / note + captcha" },
    { id: "T2", type: "serviceTask", name: "POST /requests/new" },
    { id: "T3", type: "serviceTask", name: "ConsumeCaptcha" },
    { id: "G1", type: "exclusiveGateway", name: "Captcha/input OK?" },
    { id: "E1", type: "endEvent", name: "Error flash → /requests/new" },
    { id: "T4", type: "serviceTask", name: "Parse items + store uploads" },
    { id: "T5", type: "serviceTask", name: "CreatePurchaseRequest" },
    { id: "T6", type: "serviceTask", name: "Save Mongo PurchaseRequest" },
    { id: "T7", type: "serviceTask", name: "SaveDidarDeal (CRM)" },
    { id: "T8", type: "serviceTask", name: "Flash OK + clearCart flag" },
    { id: "E2", type: "endEvent", name: "Redirect /requests" },
  ],
  flows: [
    { id: "d1", from: "S", to: "T1" },
    { id: "d2", from: "T1", to: "T2" },
    { id: "d3", from: "T2", to: "T3" },
    { id: "d4", from: "T3", to: "G1" },
    { id: "d5", from: "G1", to: "E1", name: "no" },
    { id: "d6", from: "G1", to: "T4", name: "yes" },
    { id: "d7", from: "T4", to: "T5" },
    { id: "d8", from: "T5", to: "T6" },
    { id: "d9", from: "T6", to: "T7" },
    { id: "d10", from: "T7", to: "T8" },
    { id: "d11", from: "T8", to: "E2" },
  ],
});

// ─── 06 Purchase history ────────────────────────────────────
add("06-purchase-history.bpmn", {
  processId: "Process_AsIs_PurchaseHistory",
  processName: "AS-IS Purchase history listing",
  documentation:
    "Source: ListPurchaseHistoryPageForCustomer — filters out تأیید شده / رد شده (MaryamAlipoor port)",
  nodes: [
    { id: "S", type: "startEvent", name: "GET /requests or history API" },
    { id: "T1", type: "serviceTask", name: "RequireCustomer" },
    { id: "T2", type: "serviceTask", name: "ListPurchaseRequests" },
    { id: "T3", type: "serviceTask", name: "Filter by DealStatusLabel" },
    { id: "G1", type: "exclusiveGateway", name: "Approved/Rejected?" },
    { id: "T4", type: "serviceTask", name: "Hide row" },
    { id: "T5", type: "serviceTask", name: "Include in page" },
    { id: "T6", type: "serviceTask", name: "Paginate + format API/EJS" },
    { id: "E", type: "endEvent", name: "Render history" },
  ],
  flows: [
    { id: "e1", from: "S", to: "T1" },
    { id: "e2", from: "T1", to: "T2" },
    { id: "e3", from: "T2", to: "T3" },
    { id: "e4", from: "T3", to: "G1" },
    { id: "e5", from: "G1", to: "T4", name: "yes → skip" },
    { id: "e6", from: "G1", to: "T5", name: "no → keep" },
    { id: "e7", from: "T4", to: "T6" },
    { id: "e8", from: "T5", to: "T6" },
    { id: "e9", from: "T6", to: "E" },
  ],
});

// ─── 07 Finance / SQL invoices ──────────────────────────────
add("07-finance-invoices.bpmn", {
  processId: "Process_AsIs_FinanceInvoices",
  processName: "AS-IS Customer finance & SQL invoices",
  documentation: "Source: customer.routes finance/invoices; utils/sql-invoices.ts; customer-finance/insights",
  nodes: [
    { id: "S", type: "startEvent", name: "GET /finance or invoices tab" },
    { id: "T1", type: "serviceTask", name: "RequireCustomer" },
    { id: "T2", type: "serviceTask", name: "Resolve owned Didar deal IDs" },
    { id: "T3", type: "serviceTask", name: "LoadSqlInvoices (mssql)" },
    { id: "G1", type: "exclusiveGateway", name: "SQL OK?" },
    { id: "T4", type: "serviceTask", name: "Set invoiceError flag" },
    { id: "T5", type: "serviceTask", name: "LoadCustomerInsights" },
    { id: "T6", type: "userTask", name: "Render finance / invoice detail" },
    { id: "E", type: "endEvent", name: "Done" },
  ],
  flows: [
    { id: "g1", from: "S", to: "T1" },
    { id: "g2", from: "T1", to: "T2" },
    { id: "g3", from: "T2", to: "T3" },
    { id: "g4", from: "T3", to: "G1" },
    { id: "g5", from: "G1", to: "T4", name: "error" },
    { id: "g6", from: "G1", to: "T5", name: "ok" },
    { id: "g7", from: "T4", to: "T5" },
    { id: "g8", from: "T5", to: "T6" },
    { id: "g9", from: "T6", to: "E" },
  ],
});

// ─── 08 Payments ────────────────────────────────────────────
add("08-payments.bpmn", {
  processId: "Process_AsIs_Payments",
  processName: "AS-IS Customer payment report + developer review",
  documentation: "Source: customer.routes payment POST; payments.routes.ts developer review; customer-payments.ts",
  nodes: [
    { id: "S1", type: "startEvent", name: "Customer submits payment" },
    { id: "T1", type: "serviceTask", name: "Validate + save CustomerPayment" },
    { id: "E1", type: "endEvent", name: "Pending review" },
    { id: "break1", break: true },
    { id: "S2", type: "startEvent", name: "Developer opens /developer/payments" },
    { id: "T2", type: "userTask", name: "Review payment list" },
    { id: "T3", type: "serviceTask", name: "POST review approve/reject" },
    { id: "T4", type: "serviceTask", name: "Update status + flash" },
    { id: "E2", type: "endEvent", name: "Visible to customer" },
  ],
  flows: [
    { id: "h1", from: "S1", to: "T1" },
    { id: "h2", from: "T1", to: "E1" },
    { id: "h3", from: "S2", to: "T2" },
    { id: "h4", from: "T2", to: "T3" },
    { id: "h5", from: "T3", to: "T4" },
    { id: "h6", from: "T4", to: "E2" },
  ],
});

// ─── 09 Didar sync ──────────────────────────────────────────
add("09-didar-sync.bpmn", {
  processId: "Process_AsIs_DidarSync",
  processName: "AS-IS Developer Didar sync",
  documentation: "Source: developer.routes.ts DidarSyncPost; routes/helpers/didar-sync.ts; utils/didar.ts",
  nodes: [
    { id: "S", type: "startEvent", name: "POST /developer/*/sync" },
    { id: "T1", type: "serviceTask", name: "RequireDeveloper" },
    { id: "T2", type: "serviceTask", name: "Load Didar API key (settings)" },
    { id: "T3", type: "serviceTask", name: "Page Didar API (users/companies/...)" },
    { id: "T4", type: "serviceTask", name: "Upsert Mongo didar-* collections" },
    { id: "G1", type: "exclusiveGateway", name: "More pages?" },
    { id: "T5", type: "serviceTask", name: "Post-sync hooks (purchase sync etc.)" },
    { id: "T6", type: "serviceTask", name: "Flash success/error" },
    { id: "E", type: "endEvent", name: "Redirect grid page" },
  ],
  flows: [
    { id: "i1", from: "S", to: "T1" },
    { id: "i2", from: "T1", to: "T2" },
    { id: "i3", from: "T2", to: "T3" },
    { id: "i4", from: "T3", to: "T4" },
    { id: "i5", from: "T4", to: "G1" },
    { id: "i6", from: "G1", to: "T3", name: "yes" },
    { id: "i7", from: "G1", to: "T5", name: "no" },
    { id: "i8", from: "T5", to: "T6" },
    { id: "i9", from: "T6", to: "E" },
  ],
});

// ─── 10 Didar pre-invoice webhook ───────────────────────────
add("10-didar-preinvoice-webhook.bpmn", {
  processId: "Process_AsIs_DidarPreInvoiceWebhook",
  processName: "AS-IS Didar pre-invoice webhook → SMS",
  documentation:
    "Source: routes/webhooks.ts; didar-pre-invoice-webhook.ts; sms.ts. NOTE AS-IS: authOk logged true without signature check.",
  nodes: [
    { id: "S", type: "startEvent", name: "POST /webhooks/didar/pre-invoice" },
    { id: "T1", type: "serviceTask", name: "Parse body + external id" },
    { id: "T2", type: "serviceTask", name: "ProcessDidarPreInvoiceWebhook" },
    { id: "G1", type: "exclusiveGateway", name: "Outcome?" },
    { id: "T3", type: "serviceTask", name: "Send Ghasedak SMS (if needed)" },
    { id: "T4", type: "serviceTask", name: "RecordWebhookLog" },
    { id: "Eok", type: "endEvent", name: "200 JSON ok" },
    { id: "Eskip", type: "endEvent", name: "200 skipped" },
    { id: "Efail", type: "endEvent", name: "500 failed" },
  ],
  flows: [
    { id: "j1", from: "S", to: "T1" },
    { id: "j2", from: "T1", to: "T2" },
    { id: "j3", from: "T2", to: "G1" },
    { id: "j4", from: "G1", to: "T3", name: "process + SMS" },
    { id: "j5", from: "G1", to: "T4", name: "skip/fail path" },
    { id: "j6", from: "T3", to: "T4" },
    { id: "j7", from: "T4", to: "Eok", name: "ok" },
    { id: "j8", from: "T4", to: "Eskip", name: "skipped" },
    { id: "j9", from: "T4", to: "Efail", name: "failed" },
  ],
});

// ─── 11 Bale (partial AS-IS) ────────────────────────────────
add("11-bale-messaging.bpmn", {
  processId: "Process_AsIs_Bale",
  processName: "AS-IS Bale messenger (partial)",
  documentation:
    "Source: bale.routes.ts; utils/bale.ts. GAP: RegisterBaleWebhook builds URL but inbound POST /webhooks/bale/:secret is NOT mounted.",
  nodes: [
    { id: "S1", type: "startEvent", name: "Developer configures Bale token" },
    { id: "T1", type: "serviceTask", name: "Save token in PanelSettings" },
    { id: "T2", type: "serviceTask", name: "RegisterBaleWebhook (outbound)" },
    { id: "E1", type: "endEvent", name: "Telegram-like webhook registered at Didar/Bale" },
    { id: "break1", break: true },
    { id: "S2", type: "startEvent", name: "Inbound Bale update (expected)" },
    { id: "T3", type: "serviceTask", name: "POST /webhooks/bale/:secret" },
    { id: "G1", type: "exclusiveGateway", name: "Route exists?" },
    { id: "E2", type: "endEvent", name: "AS-IS: 404 — not implemented" },
    { id: "T4", type: "serviceTask", name: "ProcessBaleWebhookBody (code exists, unused)" },
    { id: "E3", type: "endEvent", name: "Would process message" },
  ],
  flows: [
    { id: "k1", from: "S1", to: "T1" },
    { id: "k2", from: "T1", to: "T2" },
    { id: "k3", from: "T2", to: "E1" },
    { id: "k4", from: "S2", to: "T3" },
    { id: "k5", from: "T3", to: "G1" },
    { id: "k6", from: "G1", to: "E2", name: "no (AS-IS)" },
    { id: "k7", from: "G1", to: "T4", name: "yes (TO-BE)" },
    { id: "k8", from: "T4", to: "E3" },
  ],
});

// ─── 12 SMS admin ───────────────────────────────────────────
add("12-sms-admin.bpmn", {
  processId: "Process_AsIs_SmsAdmin",
  processName: "AS-IS SMS settings & test send",
  documentation: "Source: sms.routes.ts; utils/sms.ts (Ghasedak)",
  nodes: [
    { id: "S", type: "startEvent", name: "Developer SMS pages" },
    { id: "T1", type: "userTask", name: "View/edit SMS settings" },
    { id: "T2", type: "serviceTask", name: "POST save settings" },
    { id: "T3", type: "serviceTask", name: "POST test send" },
    { id: "T4", type: "serviceTask", name: "Ghasedak API + SmsLog" },
    { id: "E", type: "endEvent", name: "Flash result" },
  ],
  flows: [
    { id: "l1", from: "S", to: "T1" },
    { id: "l2", from: "T1", to: "T2" },
    { id: "l3", from: "T1", to: "T3" },
    { id: "l4", from: "T2", to: "E" },
    { id: "l5", from: "T3", to: "T4" },
    { id: "l6", from: "T4", to: "E" },
  ],
});

// ─── 13 Settings ────────────────────────────────────────────
add("13-developer-settings.bpmn", {
  processId: "Process_AsIs_Settings",
  processName: "AS-IS Developer settings",
  documentation: "Source: settings.routes.ts; utils/settings.ts PanelSettings singleton",
  nodes: [
    { id: "S", type: "startEvent", name: "GET /developer/settings" },
    { id: "T1", type: "serviceTask", name: "RequireDeveloper" },
    { id: "T2", type: "userTask", name: "Edit Didar/Bale/Sepidar/registration/debug" },
    { id: "T3", type: "serviceTask", name: "POST save* handlers" },
    { id: "T4", type: "serviceTask", name: "Persist PanelSettings + clear cache" },
    { id: "E", type: "endEvent", name: "Redirect with flash" },
  ],
  flows: [
    { id: "m1", from: "S", to: "T1" },
    { id: "m2", from: "T1", to: "T2" },
    { id: "m3", from: "T2", to: "T3" },
    { id: "m4", from: "T3", to: "T4" },
    { id: "m5", from: "T4", to: "E" },
  ],
});

// ─── 14 Expert deals ────────────────────────────────────────
add("14-expert-deals.bpmn", {
  processId: "Process_AsIs_ExpertDeals",
  processName: "AS-IS Expert deal workspace (feature-flagged)",
  documentation: "Source: expert.routes.ts; EXPERT_PANEL_ENABLED; deal-workspace / expert-deals utils",
  nodes: [
    { id: "S", type: "startEvent", name: "GET /expert" },
    { id: "G0", type: "exclusiveGateway", name: "EXPERT_PANEL_ENABLED?" },
    { id: "E0", type: "endEvent", name: "Blocked / unavailable" },
    { id: "T1", type: "serviceTask", name: "RequireExpert + access check" },
    { id: "T2", type: "userTask", name: "List expert deals" },
    { id: "T3", type: "userTask", name: "Open deal workspace" },
    { id: "T4", type: "serviceTask", name: "POST updates / documents" },
    { id: "T5", type: "serviceTask", name: "Sync to Didar where needed" },
    { id: "E", type: "endEvent", name: "Done" },
  ],
  flows: [
    { id: "n1", from: "S", to: "G0" },
    { id: "n2", from: "G0", to: "E0", name: "no (default)" },
    { id: "n3", from: "G0", to: "T1", name: "yes" },
    { id: "n4", from: "T1", to: "T2" },
    { id: "n5", from: "T2", to: "T3" },
    { id: "n6", from: "T3", to: "T4" },
    { id: "n7", from: "T4", to: "T5" },
    { id: "n8", from: "T5", to: "E" },
  ],
});

// ─── 15 Account ─────────────────────────────────────────────
add("15-account.bpmn", {
  processId: "Process_AsIs_Account",
  processName: "AS-IS Account settings",
  documentation: "Source: account.routes.ts — profile/password per role; Didar person update for customers",
  nodes: [
    { id: "S", type: "startEvent", name: "GET /account" },
    { id: "T1", type: "serviceTask", name: "RequireAuth" },
    { id: "T2", type: "userTask", name: "View/edit profile or password" },
    { id: "T3", type: "serviceTask", name: "POST account update" },
    { id: "G1", type: "exclusiveGateway", name: "Customer role?" },
    { id: "T4", type: "serviceTask", name: "UpdateDidarPersonProfile" },
    { id: "T5", type: "serviceTask", name: "Update Member password hash" },
    { id: "E", type: "endEvent", name: "Flash + redirect" },
  ],
  flows: [
    { id: "o1", from: "S", to: "T1" },
    { id: "o2", from: "T1", to: "T2" },
    { id: "o3", from: "T2", to: "T3" },
    { id: "o4", from: "T3", to: "G1" },
    { id: "o5", from: "G1", to: "T4", name: "customer profile" },
    { id: "o6", from: "G1", to: "T5", name: "member/dev password" },
    { id: "o7", from: "T4", to: "E" },
    { id: "o8", from: "T5", to: "E" },
  ],
});

// ─── 00 Overview collaboration-style process ────────────────
add("00-overview.bpmn", {
  processId: "Process_AsIs_Overview",
  processName: "AS-IS Damoon Customer Club — flow map overview",
  documentation:
    "Index of implemented AS-IS flows. Open sibling *.bpmn files for detail. See docs/README-AS-IS.md.",
  nodes: [
    { id: "S", type: "startEvent", name: "User / System event" },
    { id: "G", type: "exclusiveGateway", name: "Flow family" },
    { id: "A", type: "task", name: "Auth (01–02)" },
    { id: "B", type: "task", name: "Panel/Catalog (03–04)" },
    { id: "C", type: "task", name: "Purchase (05–06)" },
    { id: "D", type: "task", name: "Finance/Payments (07–08)" },
    { id: "break1", break: true },
    { id: "E", type: "task", name: "Didar sync/webhook (09–10)" },
    { id: "F", type: "task", name: "Bale/SMS/Settings (11–13)" },
    { id: "H", type: "task", name: "Expert/Account (14–15)" },
    { id: "End", type: "endEvent", name: "See detailed BPMN files" },
  ],
  flows: [
    { id: "p1", from: "S", to: "G" },
    { id: "p2", from: "G", to: "A" },
    { id: "p3", from: "G", to: "B" },
    { id: "p4", from: "G", to: "C" },
    { id: "p5", from: "G", to: "D" },
    { id: "p6", from: "G", to: "E" },
    { id: "p7", from: "G", to: "F" },
    { id: "p8", from: "G", to: "H" },
    { id: "p9", from: "A", to: "End" },
    { id: "p10", from: "B", to: "End" },
    { id: "p11", from: "C", to: "End" },
    { id: "p12", from: "D", to: "End" },
    { id: "p13", from: "E", to: "End" },
    { id: "p14", from: "F", to: "End" },
    { id: "p15", from: "H", to: "End" },
  ],
});

fs.mkdirSync(outDir, { recursive: true });

const index = [
  "# AS-IS BPMN diagrams (bpmn.io)",
  "",
  "Open any `.bpmn` file in [bpmn.io](https://demo.bpmn.io/) (File → Open) or Camunda Modeler.",
  "",
  "Generated from the Damoon Customer Club codebase (`customer` / MaryamAlipoor).",
  "",
  "| File | Flow |",
  "|------|------|",
];

for (const { file, def } of diagrams) {
  const xml = buildBpmn(def);
  fs.writeFileSync(path.join(outDir, file), xml, "utf8");
  index.push(`| [\`${file}\`](./${file}) | ${def.processName} |`);
}

index.push(
  "",
  "## Notes",
  "",
  "- Diagrams are **AS-IS** (implemented behaviour), including known gaps (e.g. Bale inbound webhook).",
  "- `isExecutable=\"false\"` — documentation models, not engine deployables.",
  "- Regenerate: `node docs/bpmn/generate-as-is.mjs`",
  ""
);

fs.writeFileSync(path.join(outDir, "README.md"), index.join("\n"), "utf8");
console.log(`Wrote ${diagrams.length} BPMN files to ${outDir}`);
