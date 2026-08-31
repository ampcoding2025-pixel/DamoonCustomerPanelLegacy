export const META_KEYS = new Set([
  "_id",
  "__v",
  "createdAt",
  "updatedAt",
  "syncedAt",
  "payload",
  "didarId",
  "displayName",
  "companyName",
  "contactType",
  "email",
  "mobile",
  "workPhone",
  "code",
  "customerCode",
  "nationalCode",
  "city",
  "username",
  "isActive",
  "password",
  "passwordHash",
  "CanAccessToPanel",
  "lastPanelLogin",
]);

export const DIDAR_LABELS: Record<string, string> = {
  Id: "شناسه",
  UserId: "شناسه کاربر",
  CompanyId: "شناسه شرکت",
  ProductId: "شناسه محصول",
  ProductCategoryId: "شناسه دسته",
  RowID: "ردیف سپیدار",
  ItemCode: "کد محصول",
  ItemTitle: "عنوان محصول",
  Fee1: "قیمت",
  Fee2: "قیمت ۲",
  DisplayName: "نام",
  CompanyName: "شرکت",
  UserName: "ایمیل",
  username: "ایمیل ورود",
  FirstName: "نام کوچک",
  LastName: "نام خانوادگی",
  Code: "کد",
  CustomerCode: "کد مشتری",
  Email: "ایمیل",
  MobilePhone: "موبایل",
  WorkPhone: "تلفن",
  WorkPhoneExtension: "داخلی تلفن",
  NationalCode: "کد ملی",
  NationalID: "شناسه ملی",
  ZipCode: "کد پستی",
  CityTitle: "شهر",
  Title: "عنوان",
  Description: "توضیحات",
  Unit: "واحد",
  UnitPrice: "قیمت واحد",
  Quantity: "موجودی",
  Discount: "تخفیف",
  TaxPercent: "درصد مالیات",
  TaxPrice: "مبلغ مالیات",
  FinalPrice: "قیمت نهایی",
  CategoryTitle: "دسته",
  ProductCategoryTitle: "دسته",
  source: "منبع",
  Position: "سمت",
  Type: "نوع",
  _Type: "نوع سیستمی",
  ContactType: "وضعیت تماس",
  ContactStatus: "وضعیت پرونده",
  IsDisabled: "وضعیت",
  IsOwner: "مالک",
  IsVIP: "ویژه",
  IsDeleted: "حذف‌شده",
  IsMine: "متعلق به من",
  HasPicture: "تصویر دارد",
  HasAccess: "دسترسی دارد",
  HasCompany: "شرکت دارد",
  InvitationAccepted: "پذیرش دعوت",
  InvitationUrl: "لینک دعوت",
  PictureUrl: "تصویر",
  LastAccessTime: "آخرین دسترسی",
  LastUpdateTime: "آخرین به‌روزرسانی",
  RegisterTime: "زمان ثبت معامله",
  RegistrationNumber: "شماره ثبت",
  PermissionId: "شناسه دسترسی",
  Permissions: "دسترسی‌ها",
  VisibilityId: "شناسه نمایش",
  VisibilityType: "نوع نمایش",
  Owner: "مالک پرونده",
  OwnerId: "شناسه مالک",
  OwnerId_Old: "شناسه مالک قبلی",
  BackgroundInfo: "توضیحات",
  Fields: "فیلدهای سفارشی",
  Segments: "بخش‌ها",
  Feedback: "بازخورد",
  EconomicIssue: "اقتصادی",
  LeadType: "نوع سرنخ",
  LeadGenerationType: "نحوه جذب",
  KeepInTouch: "پیگیری دوره‌ای",
  CanEdit: "قابل ویرایش",
  CanDelete: "قابل حذف",
  CanAccessToPanel: "ورود به پنل",
  CompanyIsCustomer: "شرکت مشتری است",
  CompanyIsProspect: "شرکت بالقوه است",
  Address: "آدرس",
  AddressTitle: "عنوان آدرس",
  Status: "وضعیت معامله",
  PipelineTitle: "کاریز",
  PipelineStageTitle: "مرحله کاریز",
  PipelineId: "شناسه کاریز",
  PipelineStageId: "شناسه مرحله",
  Price: "مبلغ",
  EstimatedPrice: "برآورد مبلغ",
  FinalAdjustmentPrice: "مبلغ نهایی",
  ExpectedCloseDate: "تاریخ پیش‌بینی بستن",
  Probability: "احتمال موفقیت",
  IsPaid: "پرداخت‌شده",
  ChangeToWonTime: "زمان موفقیت",
  ChangeToLossTime: "زمان ناموفقی",
  LastActivityUpdateTime: "آخرین فعالیت",
  NextActivityDate: "فعالیت بعدی",
  LastTrackingTime: "آخرین پیگیری",
  NextTrackingTime: "پیگیری بعدی",
  PersonName: "شخص",
  OwnerName: "مسئول معامله",
  CreatorName: "ثبت‌کننده",
  HasTracking: "پیگیری فعال",
  IsIdle: "راکد",
  IsRotten: "فاسد",
  IsRottenInStage: "ماندن در مرحله",
  Pin: "سنجاق",
  SourceOther: "منبع دیگر",
  LostReasonNote: "دلیل ناموفقی",
  LostReasonOther: "توضیح دلیل ناموفقی",
  PaymentShortLink: "لینک پرداخت",
  InvoiceId: "شناسه فاکتور",
  InvoiceType: "نوع فاکتور",
  InvoiceNumber: "شماره فاکتور",
  IsProforma: "پیش‌فاکتور",
  ExpireDate: "تاریخ اعتبار",
  Serial: "سریال",
  Number: "شماره",
  Amount: "مبلغ",
  PaidAmount: "مبلغ پرداختی",
  PrintUrl: "چاپ",
  PdfUrl: "پی‌دی‌اف",
  OtherContactIds: "سایر مخاطبان",
  CurrencyId: "ارز",
  BizDomainId: "دامنه کسب‌وکار",
  CanChangeProbability: "تغییر احتمال",
  CanChangeToPending: "بازگشت به جاری",
  CanDeletePayment: "حذف پرداخت",
  CanEditPayment: "ویرایش پرداخت",
  CanSetLost: "امکان ناموفق",
  CanSetVisibility: "تغییر سطح مشاهده",
  CanSetWon: "امکان موفق",
  CanViewPrice: "مشاهده مبلغ",
};

const FIELD_GROUPS: Record<string, string> = {
  DisplayName: "مشخصات",
  FirstName: "مشخصات",
  LastName: "مشخصات",
  UserName: "مشخصات",
  Code: "مشخصات",
  CustomerCode: "مشخصات",
  CompanyName: "مشخصات",
  Title: "مشخصات",
  Description: "مشخصات",
  Unit: "مشخصات",
  UnitPrice: "مشخصات",
  Quantity: "مشخصات",
  Discount: "مشخصات",
  TaxPercent: "مشخصات",
  TaxPrice: "مشخصات",
  FinalPrice: "مشخصات",
  CategoryTitle: "مشخصات",
  ProductCategoryTitle: "مشخصات",
  ItemCode: "مشخصات",
  ItemTitle: "مشخصات",
  Fee1: "مشخصات",
  Fee2: "مشخصات",
  RowID: "شناسه‌ها",
  source: "وضعیت",
  Position: "مشخصات",
  Type: "مشخصات",
  NationalCode: "مشخصات",
  NationalID: "مشخصات",
  Owner: "مشخصات",
  Email: "ارتباط",
  MobilePhone: "ارتباط",
  WorkPhone: "ارتباط",
  WorkPhoneExtension: "ارتباط",
  CityTitle: "ارتباط",
  ZipCode: "ارتباط",
  Address: "ارتباط",
  AddressTitle: "ارتباط",
  IsDisabled: "وضعیت",
  IsOwner: "وضعیت",
  IsVIP: "وضعیت",
  IsDeleted: "وضعیت",
  InvitationAccepted: "وضعیت",
  HasPicture: "وضعیت",
  HasAccess: "وضعیت",
  LastAccessTime: "وضعیت",
  LastUpdateTime: "وضعیت",
  RegisterTime: "وضعیت",
  Status: "وضعیت",
  PipelineTitle: "وضعیت",
  PipelineStageTitle: "وضعیت",
  Price: "مشخصات",
  EstimatedPrice: "مشخصات",
  FinalAdjustmentPrice: "مشخصات",
  ExpectedCloseDate: "وضعیت",
  Probability: "وضعیت",
  IsPaid: "وضعیت",
  ChangeToWonTime: "وضعیت",
  ChangeToLossTime: "وضعیت",
  LastActivityUpdateTime: "وضعیت",
  NextActivityDate: "وضعیت",
  LastTrackingTime: "وضعیت",
  NextTrackingTime: "وضعیت",
  PersonName: "مشخصات",
  OwnerName: "مشخصات",
  CreatorName: "مشخصات",
  HasTracking: "وضعیت",
  IsIdle: "وضعیت",
  IsRotten: "وضعیت",
  IsRottenInStage: "وضعیت",
  Pin: "وضعیت",
  SourceOther: "مشخصات",
  LostReasonNote: "توضیحات",
  LostReasonOther: "توضیحات",
  PaymentShortLink: "پیوندها",
  InvoiceId: "شناسه‌ها",
  InvoiceType: "مشخصات",
  InvoiceNumber: "مشخصات",
  IsProforma: "وضعیت",
  ExpireDate: "وضعیت",
  Serial: "مشخصات",
  Number: "مشخصات",
  Amount: "مشخصات",
  PaidAmount: "مشخصات",
  PrintUrl: "پیوندها",
  PdfUrl: "پیوندها",
  OtherContactIds: "شناسه‌ها",
  CurrencyId: "شناسه‌ها",
  BizDomainId: "شناسه‌ها",
  PipelineId: "شناسه‌ها",
  PipelineStageId: "شناسه‌ها",
  CanChangeProbability: "دسترسی",
  CanChangeToPending: "دسترسی",
  CanDeletePayment: "دسترسی",
  CanEditPayment: "دسترسی",
  CanSetLost: "دسترسی",
  CanSetVisibility: "دسترسی",
  CanSetWon: "دسترسی",
  CanViewPrice: "دسترسی",
  ContactType: "وضعیت",
  ContactStatus: "وضعیت",
  LeadType: "وضعیت",
  KeepInTouch: "وضعیت",
  Permissions: "دسترسی",
  VisibilityType: "دسترسی",
  InvitationUrl: "پیوندها",
  PictureUrl: "پیوندها",
  BackgroundInfo: "توضیحات",
  Fields: "توضیحات",
  Segments: "توضیحات",
  Id: "شناسه‌ها",
  UserId: "شناسه‌ها",
  CompanyId: "شناسه‌ها",
  ProductId: "شناسه‌ها",
  ProductCategoryId: "شناسه‌ها",
  PermissionId: "شناسه‌ها",
  VisibilityId: "شناسه‌ها",
  OwnerId: "شناسه‌ها",
  OwnerId_Old: "شناسه‌ها",
};

const GROUP_ORDER = ["مشخصات", "مرتبط", "ارتباط", "وضعیت", "دسترسی", "پیوندها", "توضیحات", "شناسه‌ها", "سایر"];

const DIDAR_ASSET_BASE = "https://app.didar.me";

export const DIDAR_NO_PICTURE_URL = "/img/nopicture.png";

export function didarUserPictureUrl(record?: Record<string, unknown> | null): string {
  if (!isDidarTrue(record?.HasPicture)) {
    return DIDAR_NO_PICTURE_URL;
  }

  const path = didarUserPicPath(record?.PictureUrl);
  if (!path) {
    return DIDAR_NO_PICTURE_URL;
  }

  return `/developer/members/photo?u=${encodeURIComponent(path)}`;
}

function isDidarUserRecord(record?: DidarView | null): boolean {
  if (!record) {
    return false;
  }
  return (
    Object.prototype.hasOwnProperty.call(record, "UserName") ||
    Object.prototype.hasOwnProperty.call(record, "HasPicture") ||
    Object.prototype.hasOwnProperty.call(record, "UserId")
  );
}

export const USER_GRID_KEYS = ["DisplayName", "UserName", "Email", "Code", "IsDisabled", "LastAccessTime"] as const;

export const COMPANY_GRID_KEYS = [
  "CompanyName",
  "DisplayName",
  "Code",
  "CustomerCode",
  "Email",
  "MobilePhone",
  "WorkPhone",
  "Type",
  "ContactType",
  "CityTitle",
  "IsVIP",
] as const;

export const CUSTOMER_GRID_KEYS = [
  "DisplayName",
  "Code",
  "CustomerCode",
  "MobilePhone",
  "WorkPhone",
] as const;

export const PRODUCT_GRID_KEYS = [
  "Code",
  "Title",
  "Unit",
  "UnitPrice",
] as const;

export const DEAL_GRID_KEYS = [
  "Title",
  "Code",
  "Status",
  "FinalAdjustmentPrice",
  "PersonName",
  "CompanyName",
  "OwnerName",
  "RegisterTime",
] as const;

export type DidarView = Record<string, unknown> & { Id?: string };

export type DidarFieldKind = "text" | "boolean" | "status" | "date" | "url" | "json" | "id" | "ref";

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

export function isScalar(value: unknown): boolean {
  return value == null || value instanceof Date || ["string", "number", "boolean"].includes(typeof value);
}

export function labelDidarKey(key: string): string {
  return DIDAR_LABELS[key] || key;
}

export function toDidarView(doc: unknown): DidarView {
  const source =
    doc && typeof doc === "object" && !Array.isArray(doc) ? { ...(doc as Record<string, unknown>) } : {};
  const payload = source.payload;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    Object.assign(source, payload);
  }

  const record: DidarView = {};
  for (const [key, value] of Object.entries(source)) {
    if (META_KEYS.has(key)) {
      continue;
    }
    record[key] = value;
  }

  return record;
}

export function pickDidarRow(record: DidarView, keys: readonly string[]): DidarView {
  const row: DidarView = { Id: String(record?.Id || "") };
  for (const key of keys) {
    row[key] = record?.[key] ?? null;
  }
  return row;
}

export function gridProjection(keys: readonly string[]): Record<string, 0 | 1> {
  const projection: Record<string, 0 | 1> = { _id: 0, Id: 1 };
  for (const key of keys) {
    projection[key] = 1;
  }
  return projection;
}

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value);
}

function formatFaDate(value: Date): string {
  return value.toLocaleString("fa-IR", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function resolveDidarAssetUrl(value: unknown): string {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }
  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }
  if (raw.startsWith("/")) {
    return `${DIDAR_ASSET_BASE}${raw}`;
  }
  return raw;
}

const DIDAR_USER_PIC_PATH = /^\/PortalData\/Subsystems\/Profile\/UserPics\/[^/?#]+\.(jpg|jpeg|png|gif|webp)$/i;

export function didarUserPicPath(value: unknown): string {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }

  let pathname = raw.split("?")[0];
  if (/^https?:\/\//i.test(pathname)) {
    try {
      const url = new URL(pathname);
      if (url.hostname !== "app.didar.me") {
        return "";
      }
      pathname = url.pathname;
    } catch {
      return "";
    }
  }

  if (!pathname.startsWith("/")) {
    pathname = `/${pathname}`;
  }

  return DIDAR_USER_PIC_PATH.test(pathname) ? pathname : "";
}

export async function fetchDidarUserPicture(pictureUrl: unknown): Promise<{ buffer: Buffer; contentType: string } | null> {
  const path = didarUserPicPath(pictureUrl);
  if (!path) {
    return null;
  }

  try {
    const upstream = await fetch(`https://app.didar.me${path}`, {
      headers: { Accept: "image/*" },
      signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) {
      return null;
    }
    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return null;
    }
    return { buffer: Buffer.from(await upstream.arrayBuffer()), contentType };
  } catch {
    return null;
  }
}

function isUrlValue(key: string, value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }
  if (/Url$/i.test(key) || /^https?:\/\//i.test(value) || value.startsWith("/")) {
    return true;
  }
  return false;
}

function isIdKey(key: string, value: unknown): boolean {
  if (/Id$/i.test(key) || key === "Id") {
    return true;
  }
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function linkedRecordTitle(value: unknown): string {
  const row = isRecordValue(value) ? value : null;
  if (!row) {
    return "";
  }
  for (const key of ["Title", "DisplayName", "CompanyName", "UserName", "Name", "Code"]) {
    const text = row[key];
    if (text != null && String(text).trim()) {
      return String(text).trim();
    }
  }
  return "";
}

function isLinkedRecord(value: unknown): boolean {
  const row = isRecordValue(value) ? value : null;
  if (!row || row._resolved === false) {
    return false;
  }
  if (row._resolved) {
    return true;
  }
  return Boolean(linkedRecordTitle(row) && (row.Id || row.UserId || row.PipelineStageId || row.PipelineId));
}

export function formatDidarValue(key: string, value: unknown): string {
  if (value == null || value === "") {
    return "—";
  }

  if (key === "IsDisabled") {
    return value === true || value === "true" ? "غیرفعال" : "فعال";
  }

  if (key === "CanAccessToPanel") {
    return value === true || value === "true" ? "فعال" : "غیرفعال";
  }

  if (key === "Status") {
    const text = String(value).trim();
    if (value === 0 || value === "0" || /pending|جاری/i.test(text)) {
      return "جاری";
    }
    if (value === 1 || value === "1" || /won|موفق/i.test(text)) {
      return "موفق";
    }
    if (value === 2 || value === "2" || /lost|ناموفق/i.test(text)) {
      return "ناموفق";
    }
  }

  if ((key === "FinalAdjustmentPrice" || key === "Price" || key === "UnitPrice") && Number.isFinite(Number(value))) {
    return Number(value).toLocaleString("fa-IR");
  }

  if (key === "Probability" && Number.isFinite(Number(value))) {
    return `${Number(value).toLocaleString("fa-IR")}٪`;
  }

  if (typeof value === "boolean") {
    return value ? "بله" : "خیر";
  }

  if (value instanceof Date) {
    return formatFaDate(value);
  }

  if (isIsoDate(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return formatFaDate(date);
    }
  }

  if (Array.isArray(value) && value.some((item) => isLinkedRecord(item) || typeof item === "string")) {
    const labels = value
      .map((item) => (isLinkedRecord(item) ? linkedRecordTitle(item) : String(item || "").trim()))
      .filter(Boolean);
    if (labels.length) {
      return labels.join("، ");
    }
  }

  if (isLinkedRecord(value)) {
    return linkedRecordTitle(value) || "—";
  }

  if (typeof value === "object") {
    return JSON.stringify(value, null, 2);
  }

  return String(value);
}

function fieldKind(key: string, value: unknown): DidarFieldKind {
  if (key === "IsDisabled") {
    return "status";
  }
  if (typeof value === "boolean") {
    return "boolean";
  }
  if (isUrlValue(key, value)) {
    return "url";
  }
  if (value instanceof Date || isIsoDate(value)) {
    return "date";
  }
  if (isLinkedRecord(value) || (Array.isArray(value) && value.some(isLinkedRecord))) {
    return "ref";
  }
  if (value && typeof value === "object") {
    return "json";
  }
  if (isIdKey(key, value)) {
    return "id";
  }
  return "text";
}

export function detailFields(record: DidarView, nested = false): DidarDetailField[] {
  return Object.keys(record || {})
    .filter((key) => key !== "_resolved")
    .sort((a, b) => {
      const groupA = GROUP_ORDER.indexOf(FIELD_GROUPS[a] || (isLinkedRecord(record[a]) ? "مرتبط" : "سایر"));
      const groupB = GROUP_ORDER.indexOf(FIELD_GROUPS[b] || (isLinkedRecord(record[b]) ? "مرتبط" : "سایر"));
      if (groupA !== groupB) {
        return groupA - groupB;
      }
      return labelDidarKey(a).localeCompare(labelDidarKey(b), "fa");
    })
    .map((key) => {
      const value = record[key];
      const kind = fieldKind(key, value);
      const href =
        key === "PictureUrl" && isDidarUserRecord(record)
          ? didarUserPictureUrl(record)
          : kind === "url"
            ? resolveDidarAssetUrl(value)
            : undefined;
      const related =
        !nested && isRecordValue(value) && isLinkedRecord(value)
          ? detailFields(toDidarView(value), true).filter((field) => field.value && field.value !== "—")
          : undefined;

      return {
        key,
        label: labelDidarKey(key),
        value: kind === "url" ? (href ? "مشاهده" : "—") : formatDidarValue(key, value),
        group: kind === "ref" ? "مرتبط" : FIELD_GROUPS[key] || "سایر",
        kind,
        href,
        positive: key === "IsDisabled" ? isDidarStatusChecked(value) : value === true,
        complex: Boolean(value) && typeof value === "object" && kind !== "ref",
        related,
      };
    });
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) {
    return "؟";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2);
  }
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`;
}

export function didarProfile(record: DidarView): DidarProfile {
  const name = String(record.DisplayName || record.CompanyName || record.UserName || record.Title || "").trim();
  const username = String(record.UserName || "").trim();
  const code = record.Code == null || record.Code === "" ? "" : String(record.Code);
  const customerCode = record.CustomerCode == null || record.CustomerCode === "" ? "" : String(record.CustomerCode);
  const lastAccess = formatDidarValue("LastAccessTime", record.LastAccessTime);
  const hasStatus = Object.prototype.hasOwnProperty.call(record, "IsDisabled");
  const statusActive = isDidarActive(record);
  const contactType = formatDidarValue("ContactType", record.ContactType);

  return {
    name: name || "بدون نام",
    username,
    code,
    customerCode,
    lastAccess: lastAccess === "—" ? "" : lastAccess,
    pictureUrl: isDidarUserRecord(record) ? didarUserPictureUrl(record) : resolveDidarAssetUrl(record.PictureUrl),
    initials: initialsFromName(name || username),
    statusLabel: hasStatus ? (statusActive ? "فعال" : "غیرفعال") : "",
    statusActive,
    hasStatus,
    isOwner: isDidarTrue(record.IsOwner),
    isVip: isDidarTrue(record.IsVIP),
    email: String(record.Email || "").trim(),
    mobile: String(record.MobilePhone || "").trim(),
    phone: String(record.WorkPhone || "").trim(),
    city: String(record.CityTitle || "").trim(),
    companyName: String(record.CompanyName || "").trim(),
    position: String(record.Position || (record.DisplayName || record.CompanyName || record.UserName ? record.Title : "") || "").trim(),
    contactType: contactType === "—" ? "" : contactType,
  };
}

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

export type CustomerPanelAccess = {
  username: string;
  password: string;
  CanAccessToPanel: boolean;
  idPrefix: string;
  mobile: string;
};

export function ownerIdFromRecord(record: DidarView): string {
  const direct = record.OwnerId ?? record.OwnerID;
  if (direct && typeof direct === "object" && !Array.isArray(direct)) {
    const nested = direct as Record<string, unknown>;
    const nestedId = nested.Id ?? nested.UserId ?? nested.id;
    if (nestedId != null && String(nestedId).trim()) {
      return String(nestedId).trim();
    }
  } else if (direct != null && String(direct).trim()) {
    return String(direct).trim();
  }

  const owner = record.Owner;
  if (owner && typeof owner === "object" && !Array.isArray(owner)) {
    const nested = owner as Record<string, unknown>;
    const nestedId = nested.Id ?? nested.UserId ?? nested.id;
    if (nestedId != null && String(nestedId).trim()) {
      return String(nestedId).trim();
    }
  }

  return "";
}

export function didarOwnerCard(record: DidarView): DidarOwnerCard {
  const name = String(record.DisplayName || record.UserName || "").trim();
  const username = String(record.UserName || "").trim();
  const code = record.Code == null || record.Code === "" ? "" : String(record.Code);
  const hasStatus = Object.prototype.hasOwnProperty.call(record, "IsDisabled");
  const statusActive = isDidarActive(record);
  const lastAccess = formatDidarValue("LastAccessTime", record.LastAccessTime);

  return {
    id: String(record.Id || record.UserId || ""),
    name: name || "کاربر بدون نام",
    username,
    code,
    pictureUrl: didarUserPictureUrl(record),
    statusLabel: hasStatus ? (statusActive ? "فعال" : "غیرفعال") : "",
    statusActive,
    isAccountOwner: isDidarTrue(record.IsOwner),
    lastAccess: lastAccess === "—" ? "" : lastAccess,
    missing: false,
  };
}

export function missingOwnerCard(ownerId: string): DidarOwnerCard {
  return {
    id: ownerId,
    name: "این مالک در فهرست کاربران سینک نشده",
    username: "",
    code: "",
    pictureUrl: DIDAR_NO_PICTURE_URL,
    statusLabel: "",
    statusActive: false,
    isAccountOwner: false,
    lastAccess: "",
    missing: true,
  };
}

export function isDidarTrue(value: unknown): boolean {
  return value === true || value === "true";
}

export function isDidarStatusChecked(value: unknown): boolean {
  return !isDidarTrue(value);
}

export function isDidarActive(record?: DidarView | null): boolean {
  return isDidarStatusChecked(record?.IsDisabled);
}

export function gridColumns(keys: readonly string[]) {
  return keys.map((field) => {
    const wide = field === "DisplayName" || field === "CompanyName" || field === "Email" || field === "UserName" || field === "username" || field === "Title" || field === "PersonName" || field === "OwnerName";
    const date = field === "LastAccessTime" || field === "LastUpdateTime" || field === "RegisterTime" || field === "LastTrackingTime";
    const phone = field === "MobilePhone" || field === "WorkPhone";
    const code = field === "Code" || field === "CustomerCode";
    const status = field === "IsDisabled" || field === "CanAccessToPanel" || field === "Status";
    const money = field === "FinalAdjustmentPrice" || field === "Price" || field === "UnitPrice";
    return {
      field,
      headerName: labelDidarKey(field),
      minWidth: status ? 110 : money ? 130 : wide ? 180 : date ? 170 : code ? 100 : phone ? 130 : 130,
      flex: status ? 0.6 : money ? 0.8 : wide ? 1.3 : date ? 1 : code ? 0.7 : phone ? 0.9 : 1,
    };
  });
}

const EMPTY_GUID = "00000000-0000-0000-0000-000000000000";
const SKIP_DEAL_KEYS = new Set([
  "Adjustment",
  "Company",
  "Contact",
  "Creator",
  "Fields",
  "Factors",
  "InvoiceList",
  "Invoices",
  "Items",
  "LabelIds",
  "OtherContacts",
  "Owner",
  "Payments",
  "Person",
  "PreInvoices",
  "Proformas",
  "Referrer",
  "Source",
  "UserIds",
  "UserLosing",
]);
const HEADER_DEAL_KEYS = new Set(["Title", "Code", "Description", "Status", "Price", "Probability", "PipelineStageTitle", "PipelineTitle"]);

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function isEmptyDidarDisplayValue(value: unknown): boolean {
  if (value == null || value === "") {
    return true;
  }
  if (typeof value === "string" && (value === EMPTY_GUID || /^(1930|1000)-01-01/.test(value))) {
    return true;
  }
  if (Array.isArray(value) && !value.length) {
    return true;
  }
  if (value && typeof value === "object" && !Array.isArray(value) && !Object.keys(value).length) {
    return true;
  }
  return false;
}

function textFrom(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (value != null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
}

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

function partyCard(value: unknown, role: string): DidarPartyCard | null {
  const record = asObject(value);
  if (!record) {
    return null;
  }
  const name = textFrom(record, "DisplayName", "CompanyName", "UserName", "Title", "Name");
  const email = textFrom(record, "Email");
  const mobile = textFrom(record, "MobilePhone");
  const phone = textFrom(record, "WorkPhone");
  const username = textFrom(record, "UserName");
  const position = textFrom(record, "Position");
  const code = record.Code == null || record.Code === "" ? "" : String(record.Code);
  if (!name && !email && !mobile && !phone && !username) {
    return null;
  }
  return { name: name || role, role, email, mobile, phone, code, username, position };
}

function expertCard(value: unknown): DidarExpertCard | null {
  const record = asObject(value);
  if (!record) {
    return null;
  }
  const profile = didarProfile(record);
  if (profile.name === "بدون نام" && !profile.email && !profile.mobile && !profile.phone && !profile.username) {
    return null;
  }
  return {
    name: profile.name,
    initials: profile.initials,
    username: profile.username,
    code: profile.code,
    email: profile.email,
    mobile: profile.mobile,
    phone: profile.phone,
    extension: textFrom(record, "WorkPhoneExtension"),
    position: profile.position && profile.position !== profile.name ? profile.position : "",
    city: profile.city,
    companyName: profile.companyName,
    statusLabel: profile.statusLabel,
    statusActive: profile.statusActive,
    hasPicture: isDidarTrue(record.HasPicture) && Boolean(didarUserPicPath(record.PictureUrl)),
  };
}

function dealItemsFrom(deal: Record<string, unknown>): DidarDealItemView[] {
  const rows = Array.isArray(deal.Items) ? deal.Items : [];
  return rows
    .map((row) => {
      const item = asObject(row);
      if (!item) {
        return null;
      }
      const product = asObject(item.Product) || asObject(item.ProductId) || {};
      const quantity = Number(item.Quantity) || 0;
      const unitPrice = Number(item.UnitPrice ?? item.Price) || 0;
      const discount = Number(item.Discount) || 0;
      const total = Number(item.TotalPrice ?? item.FinalPrice ?? item.Amount) || quantity * unitPrice - discount;
      const title = textFrom(item, "Description", "ProductTitle", "Title") || textFrom(product, "Title", "Code") || (typeof item.ProductId === "string" ? item.ProductId : "");
      if (!title && !quantity) {
        return null;
      }
      const productId = String(item.ProductId || product.Id || "").trim();
      return {
        productId,
        title: title || "قلم معامله",
        code: textFrom(item, "ProductCode", "Code") || textFrom(product, "Code"),
        quantity,
        unit: textFrom(item, "Unit") || textFrom(product, "Unit"),
        unitPrice,
        discount,
        total,
      };
    })
    .filter((item): item is DidarDealItemView => Boolean(item));
}

function groupDealFields(fields: DidarDetailField[]): Array<{ label: string; fields: DidarDetailField[] }> {
  const map = new Map<string, DidarDetailField[]>();
  for (const field of fields) {
    const label = field.group || "سایر";
    const list = map.get(label) || [];
    list.push(field);
    map.set(label, list);
  }
  const ordered = GROUP_ORDER.filter((label) => map.has(label)).map((label) => ({ label, fields: map.get(label) || [] }));
  for (const [label, fieldsForGroup] of map) {
    if (!GROUP_ORDER.includes(label)) {
      ordered.push({ label, fields: fieldsForGroup });
    }
  }
  return ordered;
}

export function presentDidarDeal(
  deal: Record<string, unknown>,
  extras?: { stageTitle?: string; pipelineTitle?: string }
): DidarDealPresentation {
  const person = partyCard(deal.Person, "شخص");
  const company = partyCard(deal.Company, "شرکت");
  const owner = expertCard(deal.Owner);
  const creator = partyCard(deal.Creator, "ثبت‌کننده");
  const view: DidarView = {};

  for (const [key, value] of Object.entries(deal)) {
    if (SKIP_DEAL_KEYS.has(key) || HEADER_DEAL_KEYS.has(key) || isEmptyDidarDisplayValue(value)) {
      continue;
    }
    view[key] = value;
  }

  const fields = detailFields(view).filter((field) => field.value && field.value !== "—");
  const price = Number(deal.FinalAdjustmentPrice ?? deal.Price) || 0;

  return {
    title: String(deal.Title || "").trim(),
    code: deal.Code == null || deal.Code === "" ? "" : String(deal.Code),
    description: String(deal.Description || "").trim(),
    price,
    estimatedPrice: Number(deal.EstimatedPrice) || 0,
    probability: formatDidarValue("Probability", deal.Probability),
    isPaid: isDidarTrue(deal.IsPaid),
    pipelineTitle: String(extras?.pipelineTitle || "").trim(),
    stageTitle: String(extras?.stageTitle || "").trim(),
    person,
    company,
    owner,
    creator,
    items: dealItemsFrom(deal),
    groups: groupDealFields(fields),
  };
}
