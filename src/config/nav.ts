import { ROLES } from "../models/member";
import { CUSTOMER_ROLE, EXPERT_ROLE, type Role, type SessionUser } from "../types/user";
import config from "./index";

export interface NavItem {
  id: string;
  path: string;
  title: string;
  group: string;
  icon: string;
  rail: boolean;
  roles: Role[];
}

export interface NavGroup {
  id: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "panel",
    path: "/",
    title: "پیشخوان",
    group: "overview",
    icon: "home",
    rail: true,
    roles: [ROLES.MEMBER, ROLES.DEVELOPER],
  },
  {
    id: "dashboard",
    path: "/",
    title: "پیشخوان",
    group: "overview",
    icon: "home",
    rail: true,
    roles: [CUSTOMER_ROLE],
  },
  {
    id: "catalog",
    path: "/products",
    title: "محصولات",
    group: "overview",
    icon: "box",
    rail: true,
    roles: [CUSTOMER_ROLE],
  },
  {
    id: "requests",
    path: "/requests",
    title: "درخواست‌ها",
    group: "overview",
    icon: "receipt",
    rail: true,
    roles: [CUSTOMER_ROLE],
  },
  {
    id: "request-new",
    path: "/requests/new",
    title: "ثبت درخواست",
    group: "overview",
    icon: "message",
    rail: true,
    roles: [CUSTOMER_ROLE],
  },
  {
    id: "finance",
    path: "/finance",
    title: "مالی",
    group: "overview",
    icon: "wallet",
    rail: true,
    roles: [CUSTOMER_ROLE],
  },
  {
    id: "reports",
    path: "/reports",
    title: "گزارش‌ها",
    group: "overview",
    icon: "chart",
    rail: true,
    roles: [CUSTOMER_ROLE],
  },
  {
    id: "expert",
    path: "/expert",
    title: "معاملات من",
    group: "overview",
    icon: "bag",
    rail: true,
    roles: [EXPERT_ROLE],
  },
  {
    id: "developer",
    path: "/developer",
    title: "توسعه‌دهنده",
    group: "developer",
    icon: "code",
    rail: true,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "members",
    path: "/developer/members",
    title: "کاربران",
    group: "management",
    icon: "users",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "companies",
    path: "/developer/companies",
    title: "شرکت‌ها",
    group: "management",
    icon: "building",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "customers",
    path: "/developer/customers",
    title: "مشتریان",
    group: "management",
    icon: "bag",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "deals",
    path: "/developer/deals",
    title: "معاملات",
    group: "management",
    icon: "chart",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "products",
    path: "/developer/products",
    title: "محصولات",
    group: "management",
    icon: "box",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "settings",
    path: "/developer/settings",
    title: "تنظیمات پنل",
    group: "developer",
    icon: "sliders",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "developer-docs",
    path: "/developer/docs",
    title: "مستندات",
    group: "developer",
    icon: "book",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "bale-messenger",
    path: "/developer/bale-messenger",
    title: "پیام‌رسان بله",
    group: "developer",
    icon: "message",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "payments",
    path: "/developer/payments",
    title: "پرداخت‌های مشتریان",
    group: "management",
    icon: "wallet",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "webhook-logs",
    path: "/developer/webhook-logs",
    title: "وب‌هوک‌ها",
    group: "developer",
    icon: "webhook",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "sms",
    path: "/developer/sms",
    title: "پیامک",
    group: "developer",
    icon: "phone",
    rail: false,
    roles: [ROLES.DEVELOPER],
  },
  {
    id: "account",
    path: "/account",
    title: "تنظیمات حساب",
    group: "account",
    icon: "gear",
    rail: false,
    roles: [ROLES.MEMBER, ROLES.DEVELOPER, CUSTOMER_ROLE, EXPERT_ROLE],
  },
];

const NAV_GROUPS: NavGroup[] = [
  { id: "overview", label: "نمای کلی" },
  { id: "management", label: "مدیریت" },
  { id: "developer", label: "توسعه‌دهنده" },
  { id: "account", label: "حساب" },
];

export const DEVELOPER_PAGES = ["developer", "members", "companies", "customers", "deals", "products", "settings", "developer-docs", "bale-messenger", "webhook-logs", "sms", "payments"];

export interface NavOptions {
  baleMessengerEnabled?: boolean;
}

export function Initials(fullName?: string | null): string {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!parts.length) {
    return "د";
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2);
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`;
}

export function HomePathFor(user?: Pick<SessionUser, "role"> | null): string {
  if (user?.role === EXPERT_ROLE) {
    return config.expertPanelEnabled ? "/expert" : "/login";
  }
  return "/";
}

export function ItemsFor(user?: Pick<SessionUser, "role"> | null, options?: NavOptions): NavItem[] {
  const role = user?.role;
  if (!role) {
    return [];
  }

  return NAV_ITEMS.filter((item) => {
    if (item.id === "expert" && !config.expertPanelEnabled) {
      return false;
    }
    if (item.id === "bale-messenger" && !options?.baleMessengerEnabled) {
      return false;
    }
    return item.roles.includes(role);
  });
}

export function NavGroupsFor(user?: Pick<SessionUser, "role"> | null, options?: NavOptions) {
  const items = ItemsFor(user, options);

  return NAV_GROUPS.map((group) => ({
    ...group,
    items: items.filter((item) => item.group === group.id),
  })).filter((group) => group.items.length);
}

export function RailItemsFor(user?: Pick<SessionUser, "role"> | null, options?: NavOptions): NavItem[] {
  return ItemsFor(user, options).filter((item) => item.rail);
}

export function SectionsFor(user?: Pick<SessionUser, "role"> | null, options?: NavOptions) {
  return ItemsFor(user, options).map((item) => ({
    path: item.path,
    title: item.title,
    desc: item.title,
    roles: item.roles,
  }));
}

export { NAV_ITEMS, NAV_GROUPS };
