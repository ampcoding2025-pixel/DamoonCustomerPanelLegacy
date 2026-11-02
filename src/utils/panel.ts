import type { MemberModel, MemberDocument } from "../models/member";

export function Greeting(date = new Date()): string {
  const hour = date.getHours();

  if (hour < 12) {
    return "صبح به‌خیر";
  }

  if (hour < 17) {
    return "ظهر به‌خیر";
  }

  if (hour < 21) {
    return "عصر به‌خیر";
  }

  return "شب به‌خیر";
}

export function FaNumber(value: unknown): string {
  return Number(value || 0).toLocaleString("fa-IR");
}

export function CustomerPanelStats() {
  return {
    Greeting: Greeting(),
    cards: [{ id: "access", label: "وضعیت پنل", value: "فعال", hint: "ورود مجاز", tone: "brand", icon: "spark" }],
  };
}

export async function PanelStats(Member: MemberModel, member: MemberDocument) {
  const [memberCount, activeCount] = await Promise.all([
    Member.countDocuments(),
    Member.countDocuments({ isActive: true }),
  ]);

  const isDev = member.role === "developer";

  return {
    Greeting: Greeting(),
    memberCount,
    activeCount,
    cards: isDev
      ? [
          { id: "members", label: "اعضا", value: FaNumber(memberCount), hint: "حساب ثبت‌شده", tone: "brand", icon: "users" },
          { id: "active", label: "حساب فعال", value: FaNumber(activeCount), hint: "ورود مجاز", tone: "purple", icon: "spark" },
        ]
      : [{ id: "account", label: "حساب", value: "فعال", hint: "ورود مجاز", tone: "brand", icon: "spark" }],
  };
}
