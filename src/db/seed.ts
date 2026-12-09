import config from "../config";
import { Member, ROLES } from "../models/member";
import { PanelSettings, SETTINGS_KEY } from "../models/settings";

/** Branch admin (MaryamAlipoor) — highest access; credentials kept in-repo for local/dev handoff. */
const BRANCH_ADMIN = {
  fullName: "مریم علی‌پور",
  username: "09913800445",
  mobile: "09913800445",
  email: "09913800445@damoon.local",
  password: "Test@123456",
} as const;

export async function SeedPanelSettings(): Promise<void> {
  const existing = await PanelSettings.findOne({ key: SETTINGS_KEY });

  if (existing) {
    return;
  }

  await PanelSettings.create({
    key: SETTINGS_KEY,
    registrationEnabled: true,
    didarApiKey: "",
  });
}

export async function SeedDeveloper(): Promise<void> {
  const email = config.developer.email;
  const password = config.developer.password;
  const fullName = config.developer.name;
  const username = config.developer.username || email;

  if (!email || !password) {
    throw new Error(
      "DEVELOPER_EMAIL and DEVELOPER_PASSWORD must be set to seed the developer user."
    );
  }

  if (password.length < 8) {
    throw new Error("DEVELOPER_PASSWORD must be at least 8 characters.");
  }

  const existing = await Member.findOne({ $or: [{ email }, { username }] });

  if (existing) {
    let dirty = false;

    if (existing.role !== ROLES.DEVELOPER) {
      existing.role = ROLES.DEVELOPER;
      dirty = true;
    }

    if (existing.isActive !== true) {
      existing.isActive = true;
      dirty = true;
    }

    if (existing.fullName !== fullName) {
      existing.fullName = fullName;
      dirty = true;
    }

    if (existing.username !== username) {
      existing.username = username;
      dirty = true;
    }

    if (existing.email !== email) {
      existing.email = email;
      dirty = true;
    }

    if (dirty) {
      await existing.save();
    }

    console.log(`Developer user already exists: ${existing.username}`);
    return;
  }

  await Member.create({
    fullName,
    username,
    email,
    password,
    role: ROLES.DEVELOPER,
    isActive: true,
  });

  console.log(`Developer user created: ${username}`);
}

/** Upserts the MaryamAlipoor branch developer (mobile login, full panel access). */
export async function SeedBranchAdmin(): Promise<void> {
  const { fullName, username, mobile, email, password } = BRANCH_ADMIN;

  const existing = await Member.findOne({
    $or: [{ mobile }, { username }, { email }],
  }).select("+password");

  if (existing) {
    existing.fullName = fullName;
    existing.username = username;
    existing.mobile = mobile;
    existing.email = email;
    existing.role = ROLES.DEVELOPER;
    existing.isActive = true;
    existing.password = password;
    await existing.save();
    console.log(`Branch admin updated: ${mobile}`);
    return;
  }

  await Member.create({
    fullName,
    username,
    mobile,
    email,
    password,
    role: ROLES.DEVELOPER,
    isActive: true,
  });

  console.log(`Branch admin created: ${mobile}`);
}
