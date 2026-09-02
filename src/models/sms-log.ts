import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose";

export const SMS_STATUSES = ["sent", "failed", "skipped"] as const;
export type SmsStatus = (typeof SMS_STATUSES)[number];

export const SMS_KINDS = ["pre-invoice", "test", "other"] as const;
export type SmsKind = (typeof SMS_KINDS)[number];

const SmsLogSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: SMS_KINDS, required: true, default: "other" },
    provider: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, required: true },
    message: { type: String, trim: true, default: "" },
    status: { type: String, enum: SMS_STATUSES, required: true, default: "sent" },
    error: { type: String, trim: true, default: "" },
    quoteId: { type: String, trim: true, default: "" },
    dealId: { type: String, trim: true, default: "" },
    quoteNumber: { type: String, trim: true, default: "" },
    externalRef: { type: String, trim: true, default: "" },
  },
  { timestamps: true, collection: "sms_logs" }
);

SmsLogSchema.index({ createdAt: -1 });
SmsLogSchema.index({ kind: 1, createdAt: -1 });
SmsLogSchema.index({ status: 1, createdAt: -1 });
SmsLogSchema.index({ quoteId: 1, kind: 1 }, { sparse: true });

export type SmsLogAttrs = InferSchemaType<typeof SmsLogSchema>;
export type SmsLogDocument = HydratedDocument<SmsLogAttrs>;
type SmsLogModel = Model<SmsLogAttrs>;

export const SmsLog = (mongoose.models.SmsLog || mongoose.model("SmsLog", SmsLogSchema)) as SmsLogModel;
