import type {
  CustomerPanelAccess,
  DidarDealItemView,
  DidarDealPresentation,
  DidarDetailField,
  DidarExpertCard,
  DidarFieldKind,
  DidarOwnerCard as DidarOwnerCardData,
  DidarPartyCard,
  DidarProfile as DidarProfileData,
  DidarView,
} from "@/types/didar";

export type {
  CustomerPanelAccess,
  DidarDealItemView,
  DidarDealPresentation,
  DidarDetailField,
  DidarExpertCard,
  DidarFieldKind,
  DidarPartyCard,
  DidarView,
};

export const MetaKeys = new Set([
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

export const DidarLabels: Record<string, string> = {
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
  SubcategoryTitle: "زیردسته",
  GroupTitle: "گروه",
  ProductCategoryTitle: "دسته",
  source: "منبع",
  Position: "سمت",
  Type: "نوع",
  _Type: "نوع سیستمی",
  ContactType: "نوع مخاطب",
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
  EconomicIssue: "کد اقتصادی",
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

export const DidarNoPictureUrl = "/img/nopicture.png";

export function DidarUserPictureUrl(record?: Record<string, unknown> | null): string {
  if (!IsDidarTrue(record?.HasPicture)) {
    return DidarNoPictureUrl;
  }

  const path = DidarUserPicPath(record?.PictureUrl);
  if (!path) {
    return DidarNoPictureUrl;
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

export const UserGridKeys = ["DisplayName", "UserName", "Email", "Code", "IsDisabled", "LastAccessTime"] as const;

export const CompanyGridKeys = [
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

export const CustomerGridKeys = [
  "DisplayName",
  "Code",
  "CustomerCode",
  "MobilePhone",
  "WorkPhone",
] as const;

export const ProductGridKeys = [
  "Code",
  "Title",
  "CategoryTitle",
  "SubcategoryTitle",
  "Unit",
  "UnitPrice",
  "source",
] as const;

export const DealGridKeys = [
  "Title",
  "Code",
  "Status",
  "FinalAdjustmentPrice",
  "PersonName",
  "CompanyName",
  "OwnerName",
  "RegisterTime",
] as const;

export function IsScalar(value: unknown): boolean {
  return value == null || value instanceof Date || ["string", "number", "boolean"].includes(typeof value);
}

export function LabelDidarKey(key: string): string {
  return DidarLabels[key] || key;
}

export function ToDidarView(doc: unknown): DidarView {
  const source =
    doc && typeof doc === "object" && !Array.isArray(doc) ? { ...(doc as Record<string, unknown>) } : {};
  const payload = source.payload;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    Object.assign(source, payload);
  }

  const record: DidarView = {};
  for (const [key, value] of Object.entries(source)) {
    if (MetaKeys.has(key)) {
      continue;
    }
    record[key] = value;
  }

  return record;
}

export function PickDidarRow(record: DidarView, keys: readonly string[]): DidarView {
  const row: DidarView = { Id: String(record?.Id || "") };
  for (const key of keys) {
    const value = record?.[key] ?? null;
    row[key] = TranslateDidarValue(key, value) ?? value;
  }
  return row;
}

/** Persian labels for Didar's English enum values (Type, ContactType, …). */
const DIDAR_VALUE_LABELS: Record<string, Record<string, string>> = {
  Type: { company: "شرکت", person: "شخص" },
  _Type: { company: "شرکت", person: "شخص" },
  ContactType: { customer: "مشتری", lead: "سرنخ", prospect: "مشتری بالقوه", general: "عمومی", partner: "همکار", competitor: "رقیب" },
  LeadType: { general: "عمومی", hot: "داغ", warm: "گرم", cold: "سرد" },
  LeadGenerationType: { manual: "دستی", import: "ورود از فایل", form: "فرم", api: "اتصال API", web: "وب‌سایت" },
  VisibilityType: { all: "همه کاربران", owner: "فقط مالک", ownergroup: "گروه مالک", ownersubgroup: "زیرگروه مالک" },
};

export function TranslateDidarValue(key: string, value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }
  return DIDAR_VALUE_LABELS[key]?.[value.trim().toLowerCase()];
}

export function GridProjection(keys: readonly string[]): Record<string, 0 | 1> {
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

export function ResolveDidarAssetUrl(value: unknown): string {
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

export function DidarUserPicPath(value: unknown): string {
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

export async function FetchDidarUserPicture(pictureUrl: unknown): Promise<{ buffer: Buffer; contentType: string } | null> {
  const path = DidarUserPicPath(pictureUrl);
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

export function FormatDidarValue(key: string, value: unknown): string {
  if (value == null || value === "") {
    return "—";
  }

  const translated = TranslateDidarValue(key, value);
  if (translated) {
    return translated;
  }

  // Custom fields are keyed by internal ids (Field_9961_4_2); only the values mean anything to a person.
  if (key === "Fields" && value && typeof value === "object" && !Array.isArray(value)) {
    const values = Object.values(value as Record<string, unknown>)
      .filter((item) => item != null && typeof item !== "object" && String(item).trim())
      .map((item) => String(item).trim());
    return values.length ? values.join("، ") : "—";
  }

  // Didar sends some fields (e.g. ContactStatus) as `{}` when unset.
  if (value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date) && !Object.keys(value).length) {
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
  if (key === "Fields") {
    return "text";
  }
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

export function DetailFields(record: DidarView, nested = false): DidarDetailField[] {
  return Object.keys(record || {})
    .filter((key) => key !== "_resolved")
    .sort((a, b) => {
      const groupA = GROUP_ORDER.indexOf(FIELD_GROUPS[a] || (isLinkedRecord(record[a]) ? "مرتبط" : "سایر"));
      const groupB = GROUP_ORDER.indexOf(FIELD_GROUPS[b] || (isLinkedRecord(record[b]) ? "مرتبط" : "سایر"));
      if (groupA !== groupB) {
        return groupA - groupB;
      }
      return LabelDidarKey(a).localeCompare(LabelDidarKey(b), "fa");
    })
    .map((key) => {
      const value = record[key];
      const kind = fieldKind(key, value);
      const href =
        key === "PictureUrl" && isDidarUserRecord(record)
          ? DidarUserPictureUrl(record)
          : kind === "url"
            ? ResolveDidarAssetUrl(value)
            : undefined;
      const related =
        !nested && isRecordValue(value) && isLinkedRecord(value)
          ? DetailFields(ToDidarView(value), true).filter((field) => field.value && field.value !== "—")
          : undefined;

      return {
        key,
        label: LabelDidarKey(key),
        value: kind === "url" ? (href ? "مشاهده" : "—") : FormatDidarValue(key, value),
        group: kind === "ref" ? "مرتبط" : FIELD_GROUPS[key] || "سایر",
        kind,
        href,
        positive: key === "IsDisabled" ? IsDidarStatusChecked(value) : value === true,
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

export function DidarProfile(record: DidarView): DidarProfileData {
  const name = String(record.DisplayName || record.CompanyName || record.UserName || record.Title || "").trim();
  const username = String(record.UserName || "").trim();
  const code = record.Code == null || record.Code === "" ? "" : String(record.Code);
  const customerCode = record.CustomerCode == null || record.CustomerCode === "" ? "" : String(record.CustomerCode);
  const lastAccess = FormatDidarValue("LastAccessTime", record.LastAccessTime);
  const hasStatus = Object.prototype.hasOwnProperty.call(record, "IsDisabled");
  const statusActive = IsDidarActive(record);
  const contactType = FormatDidarValue("ContactType", record.ContactType);

  return {
    name: name || "بدون نام",
    username,
    code,
    customerCode,
    lastAccess: lastAccess === "—" ? "" : lastAccess,
    pictureUrl: isDidarUserRecord(record) ? DidarUserPictureUrl(record) : ResolveDidarAssetUrl(record.PictureUrl),
    initials: initialsFromName(name || username),
    statusLabel: hasStatus ? (statusActive ? "فعال" : "غیرفعال") : "",
    statusActive,
    hasStatus,
    isOwner: IsDidarTrue(record.IsOwner),
    isVip: IsDidarTrue(record.IsVIP),
    email: String(record.Email || "").trim(),
    mobile: String(record.MobilePhone || "").trim(),
    phone: String(record.WorkPhone || "").trim(),
    city: String(record.CityTitle || "").trim(),
    // Didar often leaves CompanyName empty; the hydrated CompanyId carries the linked company.
    companyName: String(record.CompanyName || (isLinkedRecord(record.CompanyId) ? linkedRecordTitle(record.CompanyId) : "") || "").trim(),
    position: String(record.Position || (record.DisplayName || record.CompanyName || record.UserName ? record.Title : "") || "").trim(),
    contactType: contactType === "—" ? "" : contactType,
  };
}

export function OwnerIdFromRecord(record: DidarView): string {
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

export function DidarOwnerCard(record: DidarView): DidarOwnerCardData {
  const name = String(record.DisplayName || record.UserName || "").trim();
  const username = String(record.UserName || "").trim();
  const code = record.Code == null || record.Code === "" ? "" : String(record.Code);
  const hasStatus = Object.prototype.hasOwnProperty.call(record, "IsDisabled");
  const statusActive = IsDidarActive(record);
  const lastAccess = FormatDidarValue("LastAccessTime", record.LastAccessTime);

  return {
    id: String(record.Id || record.UserId || ""),
    name: name || "کاربر بدون نام",
    username,
    code,
    pictureUrl: DidarUserPictureUrl(record),
    statusLabel: hasStatus ? (statusActive ? "فعال" : "غیرفعال") : "",
    statusActive,
    isAccountOwner: IsDidarTrue(record.IsOwner),
    lastAccess: lastAccess === "—" ? "" : lastAccess,
    missing: false,
  };
}

export function MissingOwnerCard(ownerId: string): DidarOwnerCardData {
  return {
    id: ownerId,
    name: "این مالک در فهرست کاربران همگام‌سازی نشده",
    username: "",
    code: "",
    pictureUrl: DidarNoPictureUrl,
    statusLabel: "",
    statusActive: false,
    isAccountOwner: false,
    lastAccess: "",
    missing: true,
  };
}

export function IsDidarTrue(value: unknown): boolean {
  return value === true || value === "true";
}

export function IsDidarStatusChecked(value: unknown): boolean {
  return !IsDidarTrue(value);
}

export function IsDidarActive(record?: DidarView | null): boolean {
  return IsDidarStatusChecked(record?.IsDisabled);
}

export function GridColumns(keys: readonly string[]) {
  return keys.map((field) => {
    const wide = field === "DisplayName" || field === "CompanyName" || field === "Email" || field === "UserName" || field === "username" || field === "Title" || field === "PersonName" || field === "OwnerName";
    const date = field === "LastAccessTime" || field === "LastUpdateTime" || field === "RegisterTime" || field === "LastTrackingTime";
    const phone = field === "MobilePhone" || field === "WorkPhone";
    const code = field === "Code" || field === "CustomerCode";
    const status = field === "IsDisabled" || field === "CanAccessToPanel" || field === "Status";
    const money = field === "FinalAdjustmentPrice" || field === "Price" || field === "UnitPrice";
    return {
      field,
      headerName: LabelDidarKey(field),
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
  const profile = DidarProfile(record);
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
    hasPicture: IsDidarTrue(record.HasPicture) && Boolean(DidarUserPicPath(record.PictureUrl)),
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

/** Didar stores deal descriptions as editor HTML; the panel shows them as pre-wrapped text. */
function htmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function PresentDidarDeal(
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

  const fields = DetailFields(view).filter((field) => field.value && field.value !== "—");
  const price = Number(deal.FinalAdjustmentPrice ?? deal.Price) || 0;

  return {
    title: String(deal.Title || "").trim(),
    code: deal.Code == null || deal.Code === "" ? "" : String(deal.Code),
    description: htmlToPlainText(String(deal.Description || "")),
    price,
    estimatedPrice: Number(deal.EstimatedPrice) || 0,
    probability: FormatDidarValue("Probability", deal.Probability),
    isPaid: IsDidarTrue(deal.IsPaid),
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
