/** Binary payload attached to a Didar CRM activity. */
export interface DidarActivityFile {
  buffer: Buffer;
  filename: string;
  mime: string;
}

/** Input required to create a completed note on a Didar deal. */
export interface SaveDidarDealNoteInput {
  dealId: string;
  ownerId: string;
  contactId: string;
  title?: string;
  resultNote: string;
}

/** Result returned after a note is saved in Didar. */
export interface DidarActivityResult {
  id: string;
}

/** Result when files are attached to a deal note. */
export interface DidarActivityWithFilesResult extends DidarActivityResult {
  attached: number;
}

/** Editable person fields synced to a Didar contact. */
export type DidarPersonProfile = {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  workPhone: string;
  city: string;
  address: string;
};

/** Didar sales pipeline with ordered stages. */
export type DidarPipeline = {
  id: string;
  title: string;
  stages: Array<{ id: string; title: string; index: number }>;
};

/** Entity kinds supported by background Didar sync jobs. */
export type DidarSyncKind = "users" | "companies" | "customers" | "products" | "deals";

/** Progress snapshot for a running or finished Didar sync job. */
export type DidarSyncProgress = {
  running: boolean;
  upserted: number;
  total: number;
  from: number;
  nextFrom: number;
  pageSize: number;
  message: string;
  error: string;
  done: boolean;
};

/** Normalized Didar record used in grids and detail views. */
export type DidarView = Record<string, unknown> & { Id?: string };

/** Rendering hint for a Didar detail field. */
export type DidarFieldKind = "text" | "boolean" | "status" | "date" | "url" | "json" | "id" | "ref";

/** Single field in a Didar entity detail panel. */
export type DidarDetailField = {
  key: string;
  label: string;
  value: string;
  group: string;
  kind: DidarFieldKind;
  href?: string;
  positive?: boolean;
  complex?: boolean;
  related?: DidarDetailField[];
};

/** Summary profile card for a Didar user or contact. */
export type DidarProfile = {
  name: string;
  username: string;
  code: string;
  customerCode: string;
  lastAccess: string;
  pictureUrl: string;
  initials: string;
  statusLabel: string;
  statusActive: boolean;
  hasStatus: boolean;
  isOwner: boolean;
  isVip: boolean;
  email: string;
  mobile: string;
  phone: string;
  city: string;
  companyName: string;
  position: string;
  contactType: string;
};

/** Owner card shown on customer detail pages. */
export type DidarOwnerCard = {
  id: string;
  name: string;
  username: string;
  code: string;
  pictureUrl: string;
  statusLabel: string;
  statusActive: boolean;
  isAccountOwner: boolean;
  lastAccess: string;
  missing: boolean;
};

/** Customer panel login credentials and access flags. */
export type CustomerPanelAccess = {
  username: string;
  password: string;
  CanAccessToPanel: boolean;
  idPrefix: string;
  mobile: string;
};

/** Party (person or company) summary on a deal. */
export type DidarPartyCard = {
  name: string;
  role: string;
  email: string;
  mobile: string;
  phone: string;
  code: string;
  username: string;
  position: string;
};

/** Expert (owner) summary card on a deal. */
export type DidarExpertCard = {
  name: string;
  initials: string;
  username: string;
  code: string;
  email: string;
  mobile: string;
  phone: string;
  extension: string;
  position: string;
  city: string;
  companyName: string;
  statusLabel: string;
  statusActive: boolean;
  hasPicture: boolean;
};

/** Single line item on a Didar deal. */
export type DidarDealItemView = {
  productId: string;
  title: string;
  code: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discount: number;
  total: number;
};

/** Full deal presentation for workspace and purchase views. */
export type DidarDealPresentation = {
  title: string;
  code: string;
  description: string;
  price: number;
  estimatedPrice: number;
  probability: string;
  isPaid: boolean;
  pipelineTitle: string;
  stageTitle: string;
  person: DidarPartyCard | null;
  company: DidarPartyCard | null;
  owner: DidarExpertCard | null;
  creator: DidarPartyCard | null;
  items: DidarDealItemView[];
  groups: Array<{ label: string; fields: DidarDetailField[] }>;
};

/** Accounting document kind (invoice vs proforma). */
export type DidarDocumentKind = "invoice" | "proforma";

/** Normalized invoice/proforma row for UI cards. */
export type DidarInvoiceView = {
  id: string;
  kind: DidarDocumentKind;
  kindLabel: string;
  title: string;
  code: string;
  amount: number;
  amountLabel: string;
  /** Upper-cased currency code; local documents report `IRR`. */
  currency: string;
  /** True when the document is priced in a foreign currency. */
  foreign: boolean;
  status: string;
  paid: boolean;
  canceled: boolean;
  /** Quote validity has passed. Official invoices leave this unset. */
  expired?: boolean;
  /** Sepidar Shamsi fiscal year. Didar proformas leave this empty. */
  fiscalYear?: string;
  date: string;
  /** ISO issue time for sorting and monthly grouping; empty when Didar sent none. */
  issuedAt: string;
  expireDate: string;
  buyerName: string;
  note: string;
  link: string;
  dealId: string;
  dealTitle: string;
  dealHref: string;
  items: Array<{ title: string; quantity: number; total: number }>;
};

/** A Didar person linked to a company (via the person's CompanyId) who exists in our customers. */
export type CompanyEmployee = {
  id: string;
  name: string;
  position: string;
  phone: string;
  panelAccess: boolean;
  hasLogin: boolean;
  deleted: boolean;
};

export type ProformaDecisionKind = "approved" | "rejected";

/** Customer's recorded answer to a proforma. */
export type ProformaDecisionView = {
  decision: ProformaDecisionKind;
  label: string;
  note: string;
  decidedAt: string;
};

/** Printable proforma sheet served by our API (mirrors the damoon-invoice layout). */
export type ProformaSheetView = {
  id: string;
  number: string;
  issueDate: string;
  validity: string;
  currencyLabel: string;
  canceled: boolean;
  seller: { name: string; registration: string; nationalId: string };
  buyer: { name: string; registration: string; nationalId: string };
  expert: { name: string; phone: string };
  items: Array<{ row: number; code: string; title: string; quantity: string; unit: string; unitPrice: string; total: string }>;
  totals: { subtotal: string; tax: string; final: string };
  notes: string;
  dealTitle: string;
  dealHref: string;
  decision: ProformaDecisionView | null;
};

/** Progress snapshot for a Sepidar product sync job. */
export type SepidarSyncProgress = {
  running: boolean;
  upserted: number;
  total: number;
  message: string;
  error: string;
  done: boolean;
};

/** Grid pagination query parsed from HTTP request. */
export type GridPageQuery = {
  page: number;
  limit: number;
  q: string;
  skip: number;
};
