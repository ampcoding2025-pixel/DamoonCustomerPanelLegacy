import type { MemberModel, MemberDocument } from "../models/member";

export function greeting(date = new Date()): string {
  const hour = date.getHours();

  if (hour < 12) {
    return "صبح بخیر";
  }

  if (hour < 17) {
    return "ظهر بخیر";
  }

  if (hour < 21) {
    return "عصر بخیر";
  }

  return "شب بخیر";
}

export function faNumber(value: unknown): string {
  return Number(value || 0).toLocaleString("fa-IR");
}

export function customerPanelStats() {
  return {
    greeting: greeting(),
    cards: [{ id: "access", label: "وضعیت پنل", value: "فعال", hint: "ورود مجاز", tone: "brand", icon: "spark" }],
  };
}

export async function panelStats(Member: MemberModel, member: MemberDocument) {
  const [memberCount, activeCount] = await Promise.all([
    Member.countDocuments(),
    Member.countDocuments({ isActive: true }),
  ]);

  const isDev = member.role === "developer";

  return {
    greeting: greeting(),
    memberCount,
    activeCount,
    cards: isDev
      ? [
          { id: "members", label: "اعضا", value: faNumber(memberCount), hint: "حساب ثبت‌شده", tone: "brand", icon: "users" },
          { id: "active", label: "حساب فعال", value: faNumber(activeCount), hint: "ورود مجاز", tone: "purple", icon: "spark" },
        ]
      : [{ id: "account", label: "حساب", value: "فعال", hint: "ورود مجاز", tone: "brand", icon: "spark" }],
  };
}
