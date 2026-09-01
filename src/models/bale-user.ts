import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose";

const BaleUserSchema = new mongoose.Schema(
  {
    baleUserId: { type: String, required: true, index: true },
    chatId: { type: String, required: true, unique: true, index: true },
    username: { type: String, trim: true, default: "" },
    profileFirstName: { type: String, trim: true, default: "" },
    profileLastName: { type: String, trim: true, default: "" },
    phoneNumber: { type: String, trim: true, default: "", index: true },
    firstName: { type: String, trim: true, default: "" },
    lastName: { type: String, trim: true, default: "" },
    onboardingStep: {
      type: String,
      enum: ["phone", "firstName", "lastName", "done"],
      default: "phone",
    },
    phonePromptSentAt: { type: Date, default: null },
    messageCount: { type: Number, default: 0 },
    lastMessageAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "bale_users" }
);

BaleUserSchema.index({ lastMessageAt: -1 });
BaleUserSchema.index({ createdAt: -1 });

export type BaleUserAttrs = InferSchemaType<typeof BaleUserSchema>;
export type BaleUserDocument = HydratedDocument<BaleUserAttrs>;
type BaleUserModel = Model<BaleUserAttrs>;

export const BaleUser = (mongoose.models.BaleUser || mongoose.model("BaleUser", BaleUserSchema)) as BaleUserModel;
