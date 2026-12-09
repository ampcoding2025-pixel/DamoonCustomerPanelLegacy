import config from "../config";
import { HomePathFor } from "../config/nav";
import { Member, ROLES, SerializeMember } from "../models/member";
import { DidarCustomer } from "../models/didar-customer";
import { DidarUser } from "../models/didar-user";
import { HashPassword } from "./password";
import { SerializeCustomer } from "./customer-access";
import { SerializeExpert } from "./expert-access";
import type { Role, SessionUser } from "../types/user";
import { CUSTOMER_ROLE, EXPERT_ROLE } from "../types/user";

/** Shared demo password for local persona switching (not for production handoff). */
export const DEMO_PERSONA_PASSWORD = "Test@123456";

export const DEMO_PERSONAS = {
  developer: {
    role: "developer" as const,
    label: "توسعه‌دهنده",
    mobile: "09913800445",
    path: "/dev/as/developer",
    home: "/",
  },
  member: {
    role: "member" as const,
    label: "عضو",
    mobile: "09910000001",
    path: "/dev/as/member",
    home: "/",
  },
  customer: {
    role: "customer" as const,
    label: "مشتری",
    mobile: "09910000002",
    path: "/dev/as/customer",
    home: "/",
  },
  expert: {
    role: "expert" as const,
    label: "کارشناس",
    mobile: "09910000003",
    path: "/dev/as/expert",
    home: "/expert",
  },
} as const;

export type SwitchableRole = keyof typeof DEMO_PERSONAS;

export function IsSwitchableRole(value: string): value is SwitchableRole {
  return Object.prototype.hasOwnProperty.call(DEMO_PERSONAS, value);
}

export async function SeedDemoPersonas(): Promise<void> {
  const password = DEMO_PERSONA_PASSWORD;

  const memberMobile = DEMO_PERSONAS.member.mobile;
  const existingMember = await Member.findOne({
    $or: [{ mobile: memberMobile }, { username: memberMobile }],
  }).select("+password");
  if (existingMember) {
    existingMember.fullName = "عضو آزمایشی";
    existingMember.username = memberMobile;
    existingMember.mobile = memberMobile;
    existingMember.email = `${memberMobile}@damoon.local`;
    existingMember.role = ROLES.MEMBER;
    existingMember.isActive = true;
    existingMember.password = password;
    await existingMember.save();
  } else {
    await Member.create({
      fullName: "عضو آزمایشی",
      username: memberMobile,
      mobile: memberMobile,
      email: `${memberMobile}@damoon.local`,
      password,
      role: ROLES.MEMBER,
      isActive: true,
    });
  }

  const customerMobile = DEMO_PERSONAS.customer.mobile;
  const customerId = "demo-customer-panel";
  const passwordHash = await HashPassword(password);
  await DidarCustomer.findOneAndUpdate(
    { Id: customerId },
    {
      $set: {
        Id: customerId,
        DisplayName: "مشتری آزمایشی",
        FirstName: "مشتری",
        LastName: "آزمایشی",
        MobilePhone: customerMobile,
        Email: `${customerMobile}@damoon.local`,
        username: customerMobile,
        password,
        passwordHash,
        CanAccessToPanel: true,
        syncedAt: new Date(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const expertMobile = DEMO_PERSONAS.expert.mobile;
  const expertId = "demo-expert-panel";
  const expertHash = await HashPassword(password);
  await DidarUser.findOneAndUpdate(
    { Id: expertId },
    {
      $set: {
        Id: expertId,
        UserId: expertId,
        DisplayName: "کارشناس آزمایشی",
        Email: `${expertMobile}@damoon.local`,
        UserName: expertMobile,
        MobilePhone: expertMobile,
        username: expertMobile,
        password,
        passwordHash: expertHash,
        IsDisabled: false,
        syncedAt: new Date(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  console.log(
    `Demo personas ready — password ${password} | member ${memberMobile} | customer ${customerMobile} | expert ${expertMobile}`
  );
}

export async function ResolvePersonaSession(role: SwitchableRole): Promise<SessionUser> {
  if (role === "developer") {
    const admin = await Member.findOne({
      $or: [{ mobile: DEMO_PERSONAS.developer.mobile }, { username: DEMO_PERSONAS.developer.mobile }],
    });
    if (!admin) {
      throw new Error("حساب توسعه‌دهنده دمو یافت نشد. سرور را یک‌بار ری‌استارت کنید.");
    }
    return SerializeMember(admin);
  }

  if (role === "member") {
    const member = await Member.findOne({
      $or: [{ mobile: DEMO_PERSONAS.member.mobile }, { username: DEMO_PERSONAS.member.mobile }],
    });
    if (!member) {
      throw new Error("حساب عضو دمو یافت نشد. سرور را یک‌بار ری‌استارت کنید.");
    }
    return SerializeMember(member);
  }

  if (role === CUSTOMER_ROLE) {
    const customer =
      (await DidarCustomer.findOne({ Id: "demo-customer-panel" }).lean()) ||
      (await DidarCustomer.findOne({ MobilePhone: DEMO_PERSONAS.customer.mobile }).lean());
    if (!customer) {
      throw new Error("حساب مشتری دمو یافت نشد. سرور را یک‌بار ری‌استارت کنید.");
    }
    return SerializeCustomer(customer);
  }

  if (role === EXPERT_ROLE) {
    if (!config.expertPanelEnabled) {
      throw new Error("پنل کارشناس خاموش است. در .env مقدار EXPERT_PANEL_ENABLED=true بگذارید و سرور را ری‌استارت کنید.");
    }
    const expert =
      (await DidarUser.findOne({ Id: "demo-expert-panel" }).lean()) ||
      (await DidarUser.findOne({ MobilePhone: DEMO_PERSONAS.expert.mobile }).lean());
    if (!expert) {
      throw new Error("حساب کارشناس دمو یافت نشد. سرور را یک‌بار ری‌استارت کنید.");
    }
    return SerializeExpert(expert);
  }

  throw new Error("نقش نامعتبر است.");
}

export function PersonaHome(role: Role): string {
  return HomePathFor({ role });
}
