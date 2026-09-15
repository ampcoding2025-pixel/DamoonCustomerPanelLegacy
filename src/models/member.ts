import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose";
import { HashPassword } from "../utils/password";
import type { Role, SessionUser } from "../types/user";

export const ROLES = {
  MEMBER: "member",
  DEVELOPER: "developer",
} as const;

const MemberSchema = new mongoose.Schema(
  {
    fullName: { type: String, trim: true, required: true },
    mobile: { type: String, trim: true, default: null, sparse: true, unique: true },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
      sparse: true,
      unique: true,
    },
    username: {
      type: String,
      trim: true,
      lowercase: true,
      required: true,
      unique: true,
      minlength: 3,
      maxlength: 24,
    },
    password: { type: String, required: true, minlength: 8, select: false },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.MEMBER,
      index: true,
    },
    isActive: { type: Boolean, default: true },
    lastLogin: { type: Date, default: null },
  },
  { timestamps: true, collection: "members" }
);

MemberSchema.pre("save", async function hashOnSave() {
  if (!this.isModified("password") || !this.password) {
    return;
  }

  this.password = await HashPassword(this.password);
});

MemberSchema.set("toJSON", {
  transform(_doc, ret) {
    delete (ret as { password?: string }).password;
    return ret;
  },
});

export type MemberAttrs = InferSchemaType<typeof MemberSchema>;
export type MemberDocument = HydratedDocument<MemberAttrs>;
export type MemberModel = Model<MemberAttrs>;

export const Member = (mongoose.models.Member || mongoose.model("Member", MemberSchema)) as MemberModel;

export function SerializeMember(
  member: Pick<MemberAttrs, "fullName" | "username" | "mobile" | "email" | "role"> & { _id: unknown; createdAt?: Date }
): SessionUser {
  const email = member.email ?? null;
  return {
    id: String(member._id),
    fullName: member.fullName,
    username: member.username || email || "",
    mobile: member.mobile ?? null,
    email,
    role: member.role as Role,
    joinedAt: member.createdAt ? new Date(member.createdAt).toISOString() : null,
  };
}

export function IsDeveloper(user?: Pick<SessionUser, "role"> | null): boolean {
  return user?.role === ROLES.DEVELOPER;
}
