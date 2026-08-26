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
  DisplayName: "نام",
  CompanyName: "شرکت",
  UserName: "نام کاربری",
  username: "نام کاربری پنل",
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
  RegisterTime: "زمان ثبت",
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

const GROUP_ORDER = ["مشخصات", "ارتباط", "وضعیت", "دسترسی", "پیوندها", "توضیحات", "شناسه‌ها", "سایر"];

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

export const USER_GRID_KEYS = ["DisplayName", "UserName", "Code", "IsDisabled", "LastAccessTime"] as const;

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
  "Title",
  "Code",
  "Unit",
  "UnitPrice",
  "Quantity",
  "Discount",
  "TaxPercent",
  "FinalPrice",
  "CategoryTitle",
] as const;

export type DidarView = Record<string, unknown> & { Id?: string };

export type DidarFieldKind = "text" | "boolean" | "status" | "date" | "url" | "json" | "id";

export type DidarDetailField = {
  key: string;
  label: string;
  value: string;
  group: string;
  kind: DidarFieldKind;
  href?: string;
  positive?: boolean;
  complex?: boolean;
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
  if (value && typeof value === "object") {
    return "json";
  }
  if (isIdKey(key, value)) {
    return "id";
  }
  return "text";
}

export function detailFields(record: DidarView): DidarDetailField[] {
  return Object.keys(record || {})
    .sort((a, b) => {
      const groupA = GROUP_ORDER.indexOf(FIELD_GROUPS[a] || "سایر");
      const groupB = GROUP_ORDER.indexOf(FIELD_GROUPS[b] || "سایر");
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

      return {
        key,
        label: labelDidarKey(key),
        value: kind === "url" ? (href ? "مشاهده" : "—") : formatDidarValue(key, value),
        group: FIELD_GROUPS[key] || "سایر",
        kind,
        href,
        positive: key === "IsDisabled" ? isDidarStatusChecked(value) : value === true,
        complex: Boolean(value) && typeof value === "object",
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
  if (direct != null && String(direct).trim()) {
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
    const wide = field === "DisplayName" || field === "CompanyName" || field === "Email" || field === "UserName" || field === "username" || field === "Title";
    const date = field === "LastAccessTime" || field === "LastUpdateTime";
    const phone = field === "MobilePhone" || field === "WorkPhone";
    const code = field === "Code" || field === "CustomerCode";
    return {
      field,
      headerName: labelDidarKey(field),
      minWidth: field === "IsDisabled" || field === "CanAccessToPanel" ? 110 : wide ? 180 : date ? 170 : code ? 100 : phone ? 130 : 130,
      flex: field === "IsDisabled" || field === "CanAccessToPanel" ? 0.6 : wide ? 1.3 : date ? 1 : code ? 0.7 : phone ? 0.9 : 1,
    };
  });
}
