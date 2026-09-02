import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose";

export const WEBHOOK_SOURCES = ["bale", "didar", "other"] as const;
export type WebhookSource = (typeof WEBHOOK_SOURCES)[number];

export const WEBHOOK_STATUSES = ["received", "processed", "rejected", "failed"] as const;
export type WebhookStatus = (typeof WEBHOOK_STATUSES)[number];

const WebhookLogSchema = new mongoose.Schema(
  {
    source: { type: String, enum: WEBHOOK_SOURCES, required: true, default: "other" },
    route: { type: String, trim: true, required: true },
    method: { type: String, trim: true, default: "POST" },
    status: { type: String, enum: WEBHOOK_STATUSES, required: true, default: "received" },
    httpStatus: { type: Number, default: 0 },
    authOk: { type: Boolean, default: false },
    externalId: { type: String, trim: true, default: "" },
    ip: { type: String, trim: true, default: "" },
    userAgent: { type: String, trim: true, default: "" },
    query: { type: String, trim: true, default: "" },
    headers: { type: mongoose.Schema.Types.Mixed, default: null },
    payload: { type: mongoose.Schema.Types.Mixed, default: null },
    payloadTruncated: { type: Boolean, default: false },
    error: { type: String, trim: true, default: "" },
    durationMs: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "webhook_logs" }
);

WebhookLogSchema.index({ createdAt: -1 });
WebhookLogSchema.index({ source: 1, createdAt: -1 });
WebhookLogSchema.index({ status: 1, createdAt: -1 });
WebhookLogSchema.index({ externalId: 1, source: 1 }, { sparse: true });

export type WebhookLogAttrs = InferSchemaType<typeof WebhookLogSchema>;
export type WebhookLogDocument = HydratedDocument<WebhookLogAttrs>;
type WebhookLogModel = Model<WebhookLogAttrs>;

export const WebhookLog = (mongoose.models.WebhookLog ||
  mongoose.model("WebhookLog", WebhookLogSchema)) as WebhookLogModel;
