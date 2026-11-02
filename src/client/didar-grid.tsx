import type { ColDef, ICellRendererParams, ValueFormatterParams } from "ag-grid-community";
import { AllCommunityModule } from "ag-grid-community";
import { AgGridProvider, AgGridReact } from "ag-grid-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { CompanyEmployee, CustomerPanelAccess, DidarDetailField, DidarOwnerCard, DidarProfile } from "@/types/didar";
import { DidarNoPictureUrl, IsDidarStatusChecked, IsDidarTrue } from "../utils/didar-view";
import type { ExpertPanelAccess } from "../utils/expert-access";
import { gridLocaleText, gridTheme } from "./grid-theme";

interface GridRow {
  Id?: string;
  DisplayName?: unknown;
  CompanyName?: unknown;
  UserName?: unknown;
  pictureUrl?: unknown;
  [key: string]: unknown;
}

interface GridColumn {
  field: string;
  headerName: string;
  minWidth?: number;
  flex?: number;
}

interface DidarGridConfig {
  rowsUrl: string;
  detailUrl: string;
  manageUrl?: string;
  columns: GridColumn[];
  emptyText?: string;
  actionLabel?: string;
  entityLabel?: string;
}

interface DetailState {
  id: string;
  title: string;
  loading: boolean;
  error: string;
  fields: DidarDetailField[];
  profile: DidarProfile | null;
  owner: DidarOwnerCard | null;
  employees: CompanyEmployee[];
  access: CustomerPanelAccess | null;
  expertAccess: ExpertPanelAccess | null;
  baleChatId: string;
}

interface GridContext {
  openDetails: (id?: string, row?: GridRow) => void;
  actionLabel: string;
  manageUrl?: string;
}

const GROUP_ORDER = ["مشخصات", "ارتباط", "وضعیت", "دسترسی", "پیوندها", "توضیحات", "شناسه‌ها", "سایر"];
const CUSTOMER_HEADER_KEYS = new Set([
  "DisplayName",
  "FirstName",
  "LastName",
  "Email",
  "MobilePhone",
  "WorkPhone",
  "Code",
  "CustomerCode",
  "IsVIP",
  "CityTitle",
  "ContactType",
  "CompanyName",
  "Title",
  "Position",
  "PictureUrl",
  "HasPicture",
  "Owner",
  "OwnerId",
  "OwnerId_Old",
  "username",
  "password",
  "passwordHash",
  "CanAccessToPanel",
]);

const USER_HEADER_KEYS = new Set([
  "DisplayName",
  "UserName",
  "Email",
  "MobilePhone",
  "WorkPhone",
  "Code",
  "PictureUrl",
  "HasPicture",
  "IsDisabled",
  "IsOwner",
  "password",
  "passwordHash",
  "lastPanelLogin",
]);

const theme = gridTheme;
const localeText = gridLocaleText;

function formatCell(key: string, value: unknown): string {
  if (value == null || value === "") {
    return "—";
  }

  if (key === "IsDisabled") {
    return IsDidarStatusChecked(value) ? "فعال" : "غیرفعال";
  }

  if (key === "CanAccessToPanel") {
    return IsDidarTrue(value) ? "فعال" : "غیرفعال";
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

  if (typeof value === "boolean") {
    return value ? "بله" : "خیر";
  }

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString("fa-IR", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    }
  }

  return String(value);
}

function emptyDetail(id: string, title: string, extra: Partial<DetailState> = {}): DetailState {
  return {
    id,
    title,
    loading: false,
    error: "",
    fields: [],
    profile: null,
    owner: null,
    employees: [],
    access: null,
    expertAccess: null,
    baleChatId: "",
    ...extra,
  };
}

function groupFields(fields: DidarDetailField[]) {
  const groups = new Map<string, DidarDetailField[]>();
  for (const field of fields) {
    const label = field.group || "سایر";
    const list = groups.get(label) || [];
    list.push(field);
    groups.set(label, list);
  }

  const known = GROUP_ORDER.filter((label) => groups.has(label)).map((label) => ({
    label,
    fields: groups.get(label) || [],
  }));
  const extra = [...groups.keys()]
    .filter((label) => !GROUP_ORDER.includes(label))
    .map((label) => ({ label, fields: groups.get(label) || [] }));
  return [...known, ...extra];
}

function ProfilePhoto({ src, alt, className }: { src?: string; alt: string; className: string }) {
  const [url, setUrl] = useState(src || DidarNoPictureUrl);

  useEffect(() => {
    setUrl(src || DidarNoPictureUrl);
  }, [src]);

  return (
    <img
      className={className}
      src={url}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (url !== DidarNoPictureUrl) {
          setUrl(DidarNoPictureUrl);
        }
      }}
    />
  );
}

function OwnerStar({ className = "text-amber-400" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center text-[1.05em] leading-none ${className}`} title="مالک" aria-label="مالک">
      ★
    </span>
  );
}

function NameWithPhoto(params: ICellRendererParams<GridRow>) {
  const name = formatCell("DisplayName", params.value);
  const src = typeof params.data?.pictureUrl === "string" ? params.data.pictureUrl : "";
  const isOwner = IsDidarTrue(params.data?.IsOwner);

  return (
    <span className="flex h-full min-w-0 items-center gap-2.5">
      {src ? <ProfilePhoto src={src} alt={name} className="h-8 w-8 shrink-0 rounded-full border border-line bg-white object-cover" /> : null}
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate">{name}</span>
        {isOwner ? <OwnerStar /> : null}
      </span>
    </span>
  );
}

function StatusBadge(params: ICellRendererParams<GridRow>) {
  const active = IsDidarStatusChecked(params.value);

  return (
    <span className="flex h-full items-center">
      <span
        className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-bold ${
          active ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
        }`}
      >
        {active ? "فعال" : "غیرفعال"}
      </span>
    </span>
  );
}

function DetailsButton(params: ICellRendererParams<GridRow, unknown, GridContext>) {
  const data = params.data;
  const context = params.context;
  const id = data?.Id;
  const label = context.actionLabel || "جزئیات";
  const className =
    "inline-flex h-8 items-center rounded-full bg-brand px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-dark no-underline";

  if (context.manageUrl && id) {
    return (
      <a className={className} href={`${context.manageUrl}${encodeURIComponent(String(id))}`}>
        {label}
      </a>
    );
  }

  return (
    <button className={className} type="button" onClick={() => context.openDetails(id, data)}>
      {label}
    </button>
  );
}

function FieldValue({ field }: { field: DidarDetailField }) {
  if (field.kind === "status" || field.kind === "boolean") {
    const on = Boolean(field.positive);
    const tone =
      field.kind === "status"
        ? on
          ? "bg-emerald-50 text-emerald-800"
          : "bg-slate-100 text-slate-600"
        : on
          ? "bg-brand-soft text-brand"
          : "bg-paper text-muted";
    return <span className={`mt-2 inline-flex h-7 items-center rounded-full px-2.5 text-xs font-bold ${tone}`}>{field.value}</span>;
  }

  if (field.kind === "url" && field.href) {
    return (
      <a className="mt-2 block truncate text-sm font-semibold text-brand hover:underline" href={field.href} target="_blank" rel="noreferrer" dir="ltr">
        {field.value}
      </a>
    );
  }

  if (field.key === "MobilePhone" || field.key === "WorkPhone") {
    return (
      <a className="mt-1.5 mb-0 block text-sm font-semibold text-brand hover:underline" href={`tel:${field.value}`} dir="ltr">
        {field.value}
      </a>
    );
  }

  if (field.key === "Email") {
    return (
      <a className="mt-1.5 mb-0 block truncate text-sm font-semibold text-brand hover:underline" href={`mailto:${field.value}`} dir="ltr">
        {field.value}
      </a>
    );
  }

  const ltr = field.kind === "id" || field.kind === "url" || field.kind === "json";
  return (
    <div>
      <p className={`mt-1.5 mb-0 text-sm font-semibold leading-6 text-ink ${field.complex ? "whitespace-pre-wrap break-all" : ""}`} dir={ltr ? "ltr" : "rtl"}>
        {field.value}
      </p>
      {field.related?.length ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {field.related.map((child) => (
            <div className="rounded-2xl bg-paper px-3 py-2" key={`${field.key}-${child.key}`}>
              <p className="m-0 text-[10px] font-bold text-muted">{child.label}</p>
              <p className="mt-1 mb-0 text-xs font-semibold leading-5 text-ink">{child.value}</p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function AccessBadge(params: ICellRendererParams<GridRow>) {
  const enabled = IsDidarTrue(params.value);

  return (
    <span className="flex h-full items-center">
      <span
        className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-bold ${
          enabled ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
        }`}
      >
        {enabled ? "فعال" : "غیرفعال"}
      </span>
    </span>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  async function copyValue() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="min-w-0 rounded-2xl bg-white px-3.5 py-3">
      <p className="m-0 text-[11px] font-bold text-muted">{label}</p>
      <div className="mt-1.5 flex items-center gap-2">
        <p className="m-0 min-w-0 flex-1 truncate text-sm font-bold text-ink" dir="ltr">
          {value || "—"}
        </p>
        {value ? (
          <button
            className="inline-flex h-8 shrink-0 items-center rounded-full bg-brand-soft px-3 text-[11px] font-bold text-brand hover:bg-[#d9e3f2]"
            type="button"
            onClick={() => void copyValue()}
          >
            {copied ? "کپی شد" : "کپی"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function AccessCard({
  access,
  busy,
  onToggle,
  onReset,
}: {
  access: CustomerPanelAccess;
  busy: boolean;
  onToggle: (enabled: boolean) => void;
  onReset: () => void;
}) {
  return (
    <section className="mb-5">
      <h3 className="mt-0 mb-3 text-xs font-black tracking-wide text-brand">ورود به پنل مشتری</h3>
      <div className="relative overflow-hidden rounded-[24px] border border-[#d3dce8] bg-gradient-to-l from-[#eef3fb] via-white to-white p-4 shadow-sm">
        <div className="pointer-events-none absolute -top-12 -left-8 h-32 w-32 rounded-full bg-brand/8" />
        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="m-0 text-[11px] font-bold text-muted">اعتبار ورود باشگاه</p>
              <p className="mt-0.5 mb-0 text-base font-black text-ink">راه‌های ورود مشتری</p>
            </div>
            <button
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition ${
                access.CanAccessToPanel ? "bg-emerald-500" : "bg-slate-300"
              } ${busy ? "opacity-60" : ""}`}
              type="button"
              disabled={busy}
              onClick={() => onToggle(!access.CanAccessToPanel)}
              aria-pressed={access.CanAccessToPanel}
              title={access.CanAccessToPanel ? "غیرفعال کردن ورود" : "فعال کردن ورود"}
            >
              <span
                className={`absolute top-1 size-6 rounded-full bg-white shadow transition ${
                  access.CanAccessToPanel ? "right-1" : "right-7"
                }`}
              />
            </button>
          </div>
          <p className="mt-2 mb-3 text-xs leading-6 text-muted">
            {access.CanAccessToPanel
              ? "این مشتری می‌تواند با ایمیل، موبایل یا ۸ کاراکتر اول شناسه وارد پنل شود."
              : "تا وقتی ورود به پنل را فعال نکنید، مشتری با این مشخصات وارد نمی‌شود."}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <CopyField label="ایمیل ورود" value={access.username} />
            <CopyField label="موبایل" value={access.mobile} />
            <CopyField label="۸ کاراکتر اول شناسه" value={access.idPrefix} />
            <CopyField label="رمز عبور" value={access.password} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-bold ${
                access.CanAccessToPanel ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
              }`}
            >
              {access.CanAccessToPanel ? "ورود به پنل فعال است" : "ورود به پنل غیرفعال است"}
            </span>
            <button
              className="inline-flex h-9 items-center rounded-full bg-white px-3.5 text-xs font-bold text-brand hover:bg-brand-soft disabled:opacity-60"
              type="button"
              disabled={busy}
              onClick={onReset}
            >
              ساخت رمز جدید
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function ExpertAccessCard({
  access,
  busy,
  onReset,
}: {
  access: ExpertPanelAccess;
  busy: boolean;
  onReset: () => void;
}) {
  return (
    <section className="mb-5">
      <h3 className="mt-0 mb-3 text-xs font-black tracking-wide text-brand">ورود به پنل کارشناس</h3>
      <div className="relative overflow-hidden rounded-[24px] border border-[#d3dce8] bg-gradient-to-l from-[#eef3fb] via-white to-white p-4 shadow-sm">
        <div className="pointer-events-none absolute -top-12 -left-8 h-32 w-32 rounded-full bg-brand/8" />
        <div className="relative">
          <p className="m-0 text-[11px] font-bold text-muted">اعتبار ورود کارشناس</p>
          <p className="mt-0.5 mb-2 text-base font-black text-ink">ورود با ایمیل دیدار</p>
          <p className="mt-0 mb-3 text-xs leading-6 text-muted">
            {access.active
              ? "اگر این کاربر در دیدار فعال باشد، با ایمیل دیدار و رمز زیر وارد پنل کارشناس می‌شود."
              : "این کاربر در دیدار غیرفعال است و نمی‌تواند وارد پنل کارشناس شود."}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <CopyField label="ایمیل ورود" value={access.email || access.username} />
            {access.email && access.username && access.email.toLowerCase() !== access.username.toLowerCase() ? (
              <CopyField label="UserName دیدار" value={access.username} />
            ) : null}
            <CopyField label="رمز عبور پنل" value={access.password} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-bold ${
                access.active && (access.username || access.email) ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
              }`}
            >
              {access.active && (access.username || access.email)
                ? "ورود با ایمیل فعال است"
                : access.active
                  ? "ایمیل ثبت نشده"
                  : "غیرفعال در دیدار"}
            </span>
            <button
              className="inline-flex h-9 items-center rounded-full bg-white px-3.5 text-xs font-bold text-brand hover:bg-brand-soft disabled:opacity-60"
              type="button"
              disabled={busy}
              onClick={onReset}
            >
              ساخت رمز جدید
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function BaleChatIdCard({
  value,
  busy,
  error,
  success,
  onSave,
}: {
  value: string;
  busy: boolean;
  error: string;
  success: string;
  onSave: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <section className="mb-5">
      <h3 className="mt-0 mb-3 text-xs font-black tracking-wide text-brand">پیام‌رسان بله</h3>
      <div className="relative overflow-hidden rounded-[24px] border border-[#d3dce8] bg-gradient-to-l from-[#eef3fb] via-white to-white p-4 shadow-sm">
        <div className="pointer-events-none absolute -top-12 -left-8 h-32 w-32 rounded-full bg-brand/8" />
        <div className="relative">
          <p className="m-0 text-[11px] font-bold text-muted">شناسه در بله</p>
          <p className="mt-0.5 mb-2 text-base font-black text-ink">اعلان درخواست خرید</p>
          <p className="mt-0 mb-3 text-xs leading-6 text-muted">
            شناسه گفتگوی کارشناس در بله را وارد کنید. با ثبت درخواست خرید توسط مشتری، پیام برای این شناسه ارسال می‌شود.
          </p>
          <label className="mb-2 block text-[11px] font-bold text-muted" htmlFor="expert-bale-chat-id">
            chat_id یا @channel
          </label>
          <input
            className="h-11 w-full rounded-xl border border-brand/15 bg-white px-3.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            id="expert-bale-chat-id"
            dir="ltr"
            maxLength={64}
            placeholder="123456789"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            autoComplete="off"
          />
          {error ? <p className="mt-2 mb-0 text-xs text-red-600">{error}</p> : null}
          {success ? <p className="mt-2 mb-0 text-xs font-semibold text-emerald-700">{success}</p> : null}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-bold ${
                value ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
              }`}
            >
              {value ? "شناسه بله ثبت شده" : "شناسه بله ثبت نشده"}
            </span>
            <button
              className="inline-flex h-9 items-center rounded-full bg-brand px-3.5 text-xs font-bold text-white hover:bg-brand-dark disabled:opacity-60"
              type="button"
              disabled={busy}
              onClick={() => onSave(draft.trim())}
            >
              {busy ? "در حال ذخیره…" : "ذخیره شناسه بله"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function OwnerCard({ owner }: { owner: DidarOwnerCard }) {
  return (
    <section className="mb-5">
      <h3 className="mt-0 mb-3 text-xs font-black tracking-wide text-brand">مالک پرونده</h3>
      <div
        className={`relative overflow-hidden rounded-[24px] border p-4 shadow-sm ${
          owner.missing ? "border-line/80 bg-paper" : "border-[#d3dce8] bg-gradient-to-l from-[#eef3fb] via-white to-white"
        }`}
      >
        {!owner.missing ? <div className="pointer-events-none absolute -top-12 -left-8 h-32 w-32 rounded-full bg-brand/8" /> : null}
        <div className="relative flex items-center gap-4">
          <div className="relative shrink-0">
            <ProfilePhoto
              src={owner.pictureUrl || DidarNoPictureUrl}
              alt={owner.name}
              className="h-16 w-16 rounded-2xl border-2 border-white bg-white object-cover shadow-md"
            />
            {owner.isAccountOwner ? (
              <span className="absolute -bottom-1 -left-1 grid size-6 place-items-center rounded-full bg-amber-300 text-xs text-amber-950 shadow" title="مالک حساب">
                ★
              </span>
            ) : null}
          </div>
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[11px] font-bold text-muted">کارشناس مسئول</p>
            <p className="mt-0.5 mb-0 flex min-w-0 items-center gap-1.5 text-base font-black text-ink">
              <span className="truncate">{owner.name}</span>
              {owner.isAccountOwner ? <OwnerStar /> : null}
            </p>
            {owner.username ? (
              <p className="mt-0.5 mb-0 truncate text-sm text-muted" dir="ltr">
                {owner.username}
              </p>
            ) : null}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {owner.statusLabel ? (
                <span
                  className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-bold ${
                    owner.statusActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {owner.statusLabel}
                </span>
              ) : null}
              {owner.code ? (
                <span className="inline-flex h-7 items-center rounded-full bg-brand-soft px-2.5 text-xs font-bold text-brand">کد {owner.code}</span>
              ) : null}
              {owner.lastAccess ? (
                <span className="inline-flex h-7 items-center rounded-full bg-white px-2.5 text-xs font-bold text-muted">
                  آخرین دسترسی {owner.lastAccess}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function EmployeesCard({ employees }: { employees: CompanyEmployee[] }) {
  const withAccess = employees.filter((item) => item.panelAccess).length;
  return (
    <section className="mb-5">
      <h3 className="mt-0 mb-1 text-xs font-black tracking-wide text-brand">کارکنان این شرکت در باشگاه مشتریان</h3>
      <p className="mt-0 mb-3 text-[11px] text-muted">
        {faCount(employees.length)} نفر در دیدار به این شرکت متصل‌اند و در فهرست مشتریان ما هستند؛ {faCount(withAccess)} نفر دسترسی پنل دارند.
      </p>
      <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
        {employees.map((item) => (
          <li key={item.id}>
            <a
              className="flex items-center justify-between gap-3 rounded-2xl border border-line/80 bg-white px-4 py-3 text-ink no-underline shadow-sm hover:border-brand/30 hover:bg-brand-soft"
              href={`/developer/customers?open=${encodeURIComponent(item.id)}`}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{item.name}</span>
                <span className="block truncate text-[11px] text-muted">
                  {[item.position, item.phone].filter(Boolean).join(" · ") || "بدون سمت و شماره"}
                </span>
              </span>
              <span
                className={`inline-flex h-6 shrink-0 items-center rounded-full px-2 text-[11px] font-bold ${
                  item.deleted
                    ? "bg-slate-100 text-slate-500"
                    : item.panelAccess
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-amber-50 text-amber-800"
                }`}
              >
                {item.deleted ? "حذف‌شده در دیدار" : item.panelAccess ? "دسترسی پنل فعال" : "بدون دسترسی پنل"}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HeroChip({ children, tone = "glass" }: { children: ReactNode; tone?: "glass" | "vip" | "ok" }) {
  const cls =
    tone === "vip"
      ? "bg-amber-300/95 text-amber-950"
      : tone === "ok"
        ? "bg-emerald-300/90 text-emerald-950"
        : "bg-white/12 text-white";
  return <span className={`inline-flex h-8 items-center rounded-full px-3 text-xs font-bold ${cls}`}>{children}</span>;
}

function ContactAction({ href, label, value, icon }: { href: string; label: string; value: string; icon: "phone" | "mail" | "pin" }) {
  const iconPath =
    icon === "mail"
      ? "M4.5 7.5h15v10h-15zM4.5 7.5 12 13l7.5-5.5"
      : icon === "pin"
        ? "M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10zM12 11.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z"
        : "M7 3.8h3l1.2 3-1.8 1.1a11 11 0 0 0 5.7 5.7l1.1-1.8 3 1.2V17a1.4 1.4 0 0 1-1.4 1.4A14 14 0 0 1 5.6 6.4 1.4 1.4 0 0 1 7 5z";

  return (
    <a
      className="inline-flex min-w-0 items-center gap-2.5 rounded-2xl bg-white/12 px-3.5 py-2.5 text-white no-underline transition hover:bg-white/20"
      href={href}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/15">
        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d={iconPath} />
        </svg>
      </span>
      <span className="min-w-0">
        <span className="block text-[10px] font-bold text-white/65">{label}</span>
        <span className="mt-0.5 block truncate text-sm font-bold" dir={icon === "pin" ? "rtl" : "ltr"}>
          {value}
        </span>
      </span>
    </a>
  );
}

function DetailsModal({
  detail,
  entityLabel,
  detailUrl,
  onClose,
  onAccessChange,
  onExpertAccessChange,
  onBaleChatIdChange,
}: {
  detail: DetailState;
  entityLabel: string;
  detailUrl: string;
  onClose: () => void;
  onAccessChange: (access: CustomerPanelAccess) => void;
  onExpertAccessChange: (access: ExpertPanelAccess) => void;
  onBaleChatIdChange: (value: string) => void;
}) {
  const profile = detail.profile;
  const isCustomer = entityLabel === "مشتری";
  const isUser = entityLabel === "کاربر";
  const [accessBusy, setAccessBusy] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [baleBusy, setBaleBusy] = useState(false);
  const [baleError, setBaleError] = useState("");
  const [baleSuccess, setBaleSuccess] = useState("");
  const groups = useMemo(() => {
    const source = isCustomer
      ? detail.fields.filter((field) => !CUSTOMER_HEADER_KEYS.has(field.key) && field.value && field.value !== "—")
      : isUser
        ? detail.fields.filter((field) => !USER_HEADER_KEYS.has(field.key) && field.value && field.value !== "—")
        : detail.fields.filter((field) => field.value && field.value !== "—");
    return groupFields(source);
  }, [detail.fields, isCustomer, isUser]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const subtitle = [profile?.companyName, profile?.position].filter(Boolean).join(" · ");

  async function updateAccess(body: { CanAccessToPanel?: boolean; resetPassword?: boolean }) {
    if (!detail.id || accessBusy) {
      return;
    }

    setAccessBusy(true);
    setAccessError("");
    try {
      const res = await fetch(`${detailUrl}${encodeURIComponent(detail.id)}/access`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        message?: string;
        access?: CustomerPanelAccess;
        expertAccess?: ExpertPanelAccess;
      };
      if (!res.ok || !payload?.ok) {
        throw new Error(payload?.message || "ذخیره دسترسی پنل انجام نشد.");
      }
      if (payload.access) {
        onAccessChange(payload.access);
      }
      if (payload.expertAccess) {
        onExpertAccessChange(payload.expertAccess);
      }
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : "ذخیره دسترسی پنل انجام نشد.");
    } finally {
      setAccessBusy(false);
    }
  }

  async function saveBaleChatId(value: string) {
    if (!detail.id || baleBusy) {
      return;
    }

    setBaleBusy(true);
    setBaleError("");
    setBaleSuccess("");
    try {
      const normalized = value.trim().replace(/\s+/g, "");
      const res = await fetch(`${detailUrl}${encodeURIComponent(detail.id)}/bale`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ baleChatId: normalized }),
      });
      const payload = (await res.json()) as { ok?: boolean; message?: string; baleChatId?: string };
      if (!res.ok || !payload?.ok) {
        throw new Error(payload?.message || "ذخیره شناسه بله انجام نشد.");
      }
      onBaleChatIdChange(String(payload.baleChatId || ""));
      setBaleSuccess(payload.message || "شناسه بله ذخیره شد.");
    } catch (err) {
      setBaleError(err instanceof Error ? err.message : "ذخیره شناسه بله انجام نشد.");
    } finally {
      setBaleBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-[#10233f]/50 backdrop-blur-[4px]" type="button" aria-label="بستن" onClick={onClose} />
      <div
        className={`relative z-10 flex max-h-[min(92vh,900px)] w-full flex-col overflow-hidden rounded-[32px] bg-paper shadow-[0_30px_80px_rgba(16,35,63,0.28)] ${
          isCustomer ? "max-w-[44rem]" : "max-w-3xl"
        }`}
      >
        <div className="relative shrink-0 overflow-hidden bg-gradient-to-l from-[#0c2254] via-[#123274] to-[#1a428f] px-6 py-6 text-white">
          <div className="pointer-events-none absolute -top-16 -left-10 h-44 w-44 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-24 right-6 h-48 w-48 rounded-full bg-white/5" />
          <div className="relative flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <div className="relative shrink-0">
                <ProfilePhoto
                  src={profile?.pictureUrl || DidarNoPictureUrl}
                  alt={profile?.name || detail.title || "تصویر پروفایل"}
                  className={`border-2 border-white/25 bg-white object-cover shadow-lg ${isCustomer ? "h-20 w-20 rounded-[22px]" : "h-16 w-16 rounded-2xl"}`}
                />
                {profile?.isVip ? (
                  <span className="absolute -bottom-1 -left-1 grid size-7 place-items-center rounded-full bg-amber-300 text-sm text-amber-950 shadow" title="ویژه">
                    ★
                  </span>
                ) : null}
              </div>
              <div className="min-w-0">
                <p className="m-0 text-[11px] font-bold tracking-wide text-white/70">پرونده {entityLabel}</p>
                <h2 className="mt-1 mb-0 flex min-w-0 items-center gap-2 text-xl font-black sm:text-[22px]">
                  <span className="truncate">{profile?.name || detail.title || "رکورد دیدار"}</span>
                  {profile?.isOwner ? <OwnerStar className="text-amber-300" /> : null}
                </h2>
                {isUser && (detail.expertAccess?.username || profile?.username || detail.expertAccess?.email || profile?.email) ? (
                  <p className="mt-1 mb-0 truncate text-sm text-white/80" dir="ltr">
                    {detail.expertAccess?.username || profile?.username || detail.expertAccess?.email || profile?.email}
                  </p>
                ) : isCustomer && detail.access?.username ? (
                  <p className="mt-1 mb-0 truncate text-sm text-white/80" dir="ltr">
                    {detail.access.username}
                  </p>
                ) : profile?.username ? (
                  <p className="mt-1 mb-0 truncate text-sm text-white/80" dir="ltr">
                    {profile.username}
                  </p>
                ) : null}
                {isCustomer && subtitle ? <p className="mt-1 mb-0 truncate text-sm text-white/80">{subtitle}</p> : null}
              </div>
            </div>
            <button
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-lg font-bold text-white hover:bg-white/25"
              type="button"
              onClick={onClose}
              aria-label="بستن"
            >
              ×
            </button>
          </div>
          <div className="relative mt-5 flex flex-wrap gap-2">
            {profile?.isVip ? <HeroChip tone="vip">ویژه</HeroChip> : null}
            {profile?.hasStatus ? (
              <HeroChip tone={profile.statusActive ? "ok" : "glass"}>{profile.statusLabel}</HeroChip>
            ) : null}
            {profile?.contactType ? <HeroChip>{profile.contactType}</HeroChip> : null}
            {profile?.customerCode ? <HeroChip>کد مشتری {profile.customerCode}</HeroChip> : null}
            {profile?.code ? <HeroChip>کد {profile.code}</HeroChip> : null}
            {isCustomer && detail.access ? (
              <HeroChip tone={detail.access.CanAccessToPanel ? "ok" : "glass"}>
                {detail.access.CanAccessToPanel ? "ورود به پنل فعال" : "ورود به پنل غیرفعال"}
              </HeroChip>
            ) : null}
            {isUser && detail.expertAccess ? (
              <HeroChip tone={detail.expertAccess.active && (detail.expertAccess.username || detail.expertAccess.email) ? "ok" : "glass"}>
                {detail.expertAccess.active && (detail.expertAccess.username || detail.expertAccess.email)
                  ? "ورود با ایمیل فعال"
                  : detail.expertAccess.active
                    ? "بدون ایمیل"
                    : "غیرفعال در دیدار"}
              </HeroChip>
            ) : null}
            {profile?.lastAccess ? <HeroChip>آخرین دسترسی {profile.lastAccess}</HeroChip> : null}
          </div>
          {(isCustomer || isUser) && (profile?.mobile || profile?.phone || profile?.email) ? (
            <div className="relative mt-4 grid gap-2 sm:grid-cols-2">
              {profile?.mobile ? <ContactAction href={`tel:${profile.mobile}`} label="موبایل" value={profile.mobile} icon="phone" /> : null}
              {profile?.phone ? <ContactAction href={`tel:${profile.phone}`} label="تلفن" value={profile.phone} icon="phone" /> : null}
              {profile?.email ? <ContactAction href={`mailto:${profile.email}`} label="ایمیل" value={profile.email} icon="mail" /> : null}
            </div>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {detail.loading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {isCustomer ? <div className="h-28 animate-pulse rounded-[24px] bg-white sm:col-span-2" /> : null}
              {Array.from({ length: 6 }).map((_, index) => (
                <div className="h-20 animate-pulse rounded-2xl bg-white" key={index} />
              ))}
            </div>
          ) : null}
          {detail.error ? <p className="m-0 text-sm text-red-600">{detail.error}</p> : null}
          {!detail.loading && !detail.error && isCustomer && detail.access ? (
            <>
              <AccessCard
                access={detail.access}
                busy={accessBusy}
                onToggle={(enabled) => void updateAccess({ CanAccessToPanel: enabled })}
                onReset={() => {
                  if (window.confirm("رمز عبور جدید ساخته شود؟ رمز فعلی دیگر کار نمی‌کند.")) {
                    void updateAccess({ resetPassword: true });
                  }
                }}
              />
              {accessError ? <p className="mb-4 text-sm text-red-600">{accessError}</p> : null}
            </>
          ) : null}
          {!detail.loading && !detail.error && isUser && detail.expertAccess ? (
            <>
              <ExpertAccessCard
                access={detail.expertAccess}
                busy={accessBusy}
                onReset={() => {
                  if (window.confirm("رمز عبور جدید ساخته شود؟ رمز فعلی دیگر کار نمی‌کند.")) {
                    void updateAccess({ resetPassword: true });
                  }
                }}
              />
              <BaleChatIdCard
                value={detail.baleChatId}
                busy={baleBusy}
                error={baleError}
                success={baleSuccess}
                onSave={(value) => void saveBaleChatId(value)}
              />
              {accessError ? <p className="mb-4 text-sm text-red-600">{accessError}</p> : null}
            </>
          ) : null}
          {!detail.loading && !detail.error && detail.owner ? <OwnerCard owner={detail.owner} /> : null}
          {!detail.loading && !detail.error && detail.employees.length ? <EmployeesCard employees={detail.employees} /> : null}
          {!detail.loading && !detail.error && groups.length === 0 && !detail.owner && !(isCustomer && detail.access) && !(isUser && detail.expertAccess) ? (
            <p className="m-0 rounded-2xl bg-white px-4 py-6 text-center text-sm text-muted">اطلاعات بیشتری برای نمایش نیست.</p>
          ) : null}
          {!detail.loading && !detail.error
            ? groups.map((group) => (
                <section className="mb-5 last:mb-0" key={group.label}>
                  <h3 className="mt-0 mb-3 text-xs font-black tracking-wide text-brand">{group.label}</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {group.fields.map((field) => (
                      <div
                        className={`rounded-2xl border border-line/80 bg-white px-4 py-3.5 shadow-sm ${
                          field.kind === "json" || field.key === "BackgroundInfo" || (field.related && field.related.length)
                            ? "sm:col-span-2"
                            : ""
                        }`}
                        key={field.key}
                      >
                        <p className="m-0 text-[11px] font-bold text-muted">{field.label}</p>
                        <FieldValue field={field} />
                      </div>
                    ))}
                  </div>
                </section>
              ))
            : null}
        </div>
        {isCustomer ? (
          <div className="flex justify-end border-t border-line bg-white px-6 py-4">
            <button
              className="inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark"
              type="button"
              onClick={onClose}
            >
              بستن پرونده
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function faCount(value: number): string {
  return Number(value || 0).toLocaleString("fa-IR");
}

function GridPager({
  page,
  pageSize,
  total,
  loading,
  onPage,
  onPageSize,
}: {
  page: number;
  pageSize: number;
  total: number;
  loading: boolean;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize) || 1);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="m-0 text-xs text-muted">
        {loading ? "در حال بارگذاری…" : `${faCount(from)} تا ${faCount(to)} از ${faCount(total)} مورد`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="h-9 rounded-full border border-brand/20 bg-paper px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
          value={pageSize}
          onChange={(event) => onPageSize(Number(event.target.value))}
          aria-label="تعداد در صفحه"
        >
          {[20, 50, 100, 200].map((size) => (
            <option key={size} value={size}>
              {faCount(size)} در صفحه
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1">
          <button
            className="inline-flex h-9 items-center rounded-full bg-brand-soft px-3 text-xs font-bold text-brand hover:bg-brand hover:text-white disabled:opacity-40"
            type="button"
            disabled={loading || page <= 1}
            onClick={() => onPage(1)}
          >
            اول
          </button>
          <button
            className="inline-flex h-9 items-center rounded-full bg-brand-soft px-3 text-xs font-bold text-brand hover:bg-brand hover:text-white disabled:opacity-40"
            type="button"
            disabled={loading || page <= 1}
            onClick={() => onPage(page - 1)}
          >
            قبلی
          </button>
          <span className="min-w-24 px-2 text-center text-xs font-bold text-ink">
            صفحه {faCount(page)} از {faCount(pageCount)}
          </span>
          <button
            className="inline-flex h-9 items-center rounded-full bg-brand-soft px-3 text-xs font-bold text-brand hover:bg-brand hover:text-white disabled:opacity-40"
            type="button"
            disabled={loading || page >= pageCount}
            onClick={() => onPage(page + 1)}
          >
            بعدی
          </button>
          <button
            className="inline-flex h-9 items-center rounded-full bg-brand-soft px-3 text-xs font-bold text-brand hover:bg-brand hover:text-white disabled:opacity-40"
            type="button"
            disabled={loading || page >= pageCount}
            onClick={() => onPage(pageCount)}
          >
            آخر
          </button>
        </div>
      </div>
    </div>
  );
}

function DidarGridApp({ rowsUrl, detailUrl, manageUrl, columns, emptyText, actionLabel, entityLabel }: DidarGridConfig) {
  const [rows, setRows] = useState<GridRow[]>([]);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<DetailState | null>(null);
  const detailsLabel = actionLabel || "جزئیات";
  const entity = entityLabel || "رکورد";

  const openDetails = useCallback(
    async (id?: string, row?: GridRow) => {
      if (!id) {
        return;
      }

      const title = String(row?.DisplayName || row?.CompanyName || row?.UserName || "جزئیات");
      setDetail(emptyDetail(id, title, { loading: true }));

      try {
        const res = await fetch(`${detailUrl}${encodeURIComponent(id)}`, {
          headers: { Accept: "application/json" },
        });
        const payload = (await res.json()) as {
          ok?: boolean;
          message?: string;
          title?: string;
          fields?: DidarDetailField[];
          profile?: DidarProfile;
          owner?: DidarOwnerCard | null;
          employees?: CompanyEmployee[];
          access?: CustomerPanelAccess | null;
          expertAccess?: ExpertPanelAccess | null;
          baleChatId?: string;
        };
        if (!res.ok || !payload?.ok) {
          throw new Error(payload?.message || "جزئیات این رکورد دریافت نشد.");
        }
        setDetail(
          emptyDetail(id, payload.title || title, {
            fields: payload.fields || [],
            profile: payload.profile || null,
            owner: payload.owner || null,
            employees: payload.employees || [],
            access: payload.access || null,
            expertAccess: payload.expertAccess || null,
            baleChatId: payload.baleChatId || "",
          })
        );
        if (payload.access) {
          const access = payload.access;
          setRows((current) =>
            current.map((row) =>
              row.Id === id ? { ...row, username: access.username, CanAccessToPanel: access.CanAccessToPanel } : row
            )
          );
        }
      } catch (err) {
        setDetail(
          emptyDetail(id, title, {
            error: err instanceof Error ? err.message : "جزئیات این رکورد دریافت نشد.",
          })
        );
      }
    },
    [detailUrl]
  );

  // Deep link: /…?open=<id> opens that record (used by company → employee links).
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("open");
    if (id) {
      void openDetails(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const columnDefs = useMemo<ColDef<GridRow>[]>(
    () => [
      ...columns.map((column) =>
        column.field === "DisplayName"
          ? {
              field: column.field,
              headerName: column.headerName,
              minWidth: column.minWidth || 180,
              flex: column.flex || 1.3,
              cellRenderer: NameWithPhoto,
            }
          : column.field === "IsDisabled"
            ? {
                field: column.field,
                headerName: column.headerName,
                minWidth: column.minWidth || 110,
                maxWidth: 140,
                flex: column.flex || 0.6,
                cellRenderer: StatusBadge,
                valueFormatter: (params: ValueFormatterParams<GridRow>) => formatCell("IsDisabled", params.value),
                filterParams: {
                  maxNumConditions: 1,
                  filterOptions: [
                    "empty",
                    {
                      displayKey: "statusActive",
                      displayName: "فعال",
                      predicate: (_filterValues: unknown[], cellValue: unknown) => IsDidarStatusChecked(cellValue),
                      numberOfInputs: 0,
                    },
                    {
                      displayKey: "statusInactive",
                      displayName: "غیرفعال",
                      predicate: (_filterValues: unknown[], cellValue: unknown) => IsDidarTrue(cellValue),
                      numberOfInputs: 0,
                    },
                  ],
                },
              }
          : column.field === "CanAccessToPanel"
            ? {
                field: column.field,
                headerName: column.headerName,
                minWidth: column.minWidth || 110,
                maxWidth: 150,
                flex: column.flex || 0.6,
                cellRenderer: AccessBadge,
                valueFormatter: (params: ValueFormatterParams<GridRow>) => formatCell("CanAccessToPanel", params.value),
                filterParams: {
                  maxNumConditions: 1,
                  filterOptions: [
                    "empty",
                    {
                      displayKey: "panelAccessOn",
                      displayName: "فعال",
                      predicate: (_filterValues: unknown[], cellValue: unknown) => IsDidarTrue(cellValue),
                      numberOfInputs: 0,
                    },
                    {
                      displayKey: "panelAccessOff",
                      displayName: "غیرفعال",
                      predicate: (_filterValues: unknown[], cellValue: unknown) => !IsDidarTrue(cellValue),
                      numberOfInputs: 0,
                    },
                  ],
                },
              }
          : {
              field: column.field,
              headerName: column.headerName,
              minWidth: column.minWidth || 140,
              flex: column.flex || 1,
              cellStyle:
                column.field === "UserName" || column.field === "username" || column.field === "Code"
                  ? { direction: "ltr", textAlign: "right" as const }
                  : undefined,
              valueFormatter: (params: ValueFormatterParams<GridRow>) => formatCell(column.field, params.value),
            }
      ),
      {
        field: "_details",
        headerName: detailsLabel,
        width: 120,
        minWidth: 120,
        maxWidth: 140,
        sortable: false,
        filter: false,
        pinned: "left",
        cellRenderer: DetailsButton,
      },
    ],
    [columns, detailsLabel]
  );

  const defaultColDef = useMemo<ColDef<GridRow>>(
    () => ({
      sortable: true,
      filter: false,
      resizable: true,
    }),
    []
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
    });
    if (debouncedQuery) {
      params.set("q", debouncedQuery);
    }

    async function loadRows() {
      setLoading(true);
      setLoadError("");
      try {
        const res = await fetch(`${rowsUrl}?${params.toString()}`, { headers: { Accept: "application/json" } });
        const payload = (await res.json()) as {
          ok?: boolean;
          message?: string;
          rows?: GridRow[];
          total?: number;
          page?: number;
        };
        if (!res.ok || !payload?.ok) {
          throw new Error(payload?.message || "بارگذاری جدول انجام نشد.");
        }
        if (!cancelled) {
          setRows(payload.rows || []);
          setTotal(Number(payload.total) || 0);
          if (payload.page && payload.page !== page) {
            setPage(payload.page);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setRows([]);
          setTotal(0);
          setLoadError(err instanceof Error ? err.message : "بارگذاری جدول انجام نشد.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadRows();
    return () => {
      cancelled = true;
    };
  }, [rowsUrl, page, pageSize, debouncedQuery]);

  return (
    <div>
      <div className="mb-4">
        <input
          className="h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-sm outline-none focus:border-brand"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="جستجو در نام، موبایل، کد یا شناسه…"
        />
      </div>
      {loadError ? <p className="mb-4 text-sm text-red-600">{loadError}</p> : null}
      <div className="relative h-[min(640px,calc(100vh-360px))] min-h-[420px] overflow-hidden rounded-[24px] border border-line">
        {loading ? (
          <div className="absolute inset-0 z-10 grid place-items-center bg-white/70 text-sm font-bold text-brand">در حال بارگذاری…</div>
        ) : null}
        <AgGridProvider modules={[AllCommunityModule]}>
          <div className="h-full w-full">
            <AgGridReact<GridRow>
              theme={theme}
              rowData={rows}
              columnDefs={columnDefs}
              defaultColDef={defaultColDef}
              enableRtl
              localeText={localeText}
              overlayNoRowsTemplate={emptyText || "موردی برای نمایش وجود ندارد"}
              pagination={false}
              context={{ openDetails, actionLabel: detailsLabel, manageUrl }}
              animateRows
              suppressCellFocus
            />
          </div>
        </AgGridProvider>
      </div>
      <GridPager
        page={page}
        pageSize={pageSize}
        total={total}
        loading={loading}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
      {detail ? (
        <DetailsModal
          detail={detail}
          entityLabel={entity}
          detailUrl={detailUrl}
          onAccessChange={(access) => {
            setDetail((current) => (current ? { ...current, access } : current));
            setRows((current) =>
              current.map((row) =>
                row.Id === detail.id
                  ? { ...row, username: access.username, CanAccessToPanel: access.CanAccessToPanel }
                  : row
              )
            );
          }}
          onExpertAccessChange={(access) => {
            setDetail((current) => (current ? { ...current, expertAccess: access } : current));
          }}
          onBaleChatIdChange={(baleChatId) => {
            setDetail((current) => (current ? { ...current, baleChatId } : current));
          }}
          onClose={() => {
            setDetail(null);
          }}
        />
      ) : null}
    </div>
  );
}

function mountDidarGrid(element: HTMLElement, config: DidarGridConfig): void {
  const root = createRoot(element);
  root.render(<DidarGridApp {...config} />);
}

function parseGridConfig(raw: string): DidarGridConfig {
  const parsed = JSON.parse(raw || "{}") as Partial<DidarGridConfig>;
  return {
    rowsUrl: String(parsed.rowsUrl || ""),
    detailUrl: String(parsed.detailUrl || ""),
    manageUrl: parsed.manageUrl ? String(parsed.manageUrl) : "",
    columns: Array.isArray(parsed.columns) ? parsed.columns : [],
    emptyText: parsed.emptyText,
    actionLabel: parsed.actionLabel ? String(parsed.actionLabel) : "",
    entityLabel: parsed.entityLabel ? String(parsed.entityLabel) : "",
  };
}

function autoMount(): void {
  const element = document.getElementById("didar-grid-root");
  const configNode = document.getElementById("didar-grid-config");
  if (!element || !configNode) {
    return;
  }

  mountDidarGrid(element, parseGridConfig(configNode.textContent || "{}"));
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", autoMount);
} else {
  autoMount();
}
