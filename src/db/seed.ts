import config from "../config";
import { Member, ROLES } from "../models/member";
import { PanelSettings, SETTINGS_KEY } from "../models/settings";

export async function seedPanelSettings(): Promise<void> {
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

export async function seedDeveloper(): Promise<void> {
  const email = config.developer.email;
  const password = config.developer.password;
  const fullName = config.developer.name;
  const username = config.developer.username;

  if (!email || !password || !username) {
    throw new Error(
      "DEVELOPER_EMAIL, DEVELOPER_USERNAME and DEVELOPER_PASSWORD must be set to seed the developer user."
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
