import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose";

export const NOTIFICATION_AUDIENCES = ["all", "customers", "members", "developers", "experts"] as const;
export const NOTIFICATION_KINDS = ["announcement", "purchase"] as const;

export type NotificationAudience = (typeof NOTIFICATION_AUDIENCES)[number];
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

const NotificationSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true, maxlength: 120 },
    body: { type: String, trim: true, required: true, maxlength: 800 },
    audience: {
      type: String,
      enum: NOTIFICATION_AUDIENCES,
      default: "all",
      index: true,
    },
    kind: {
      type: String,
      enum: NOTIFICATION_KINDS,
      default: "announcement",
      index: true,
    },
    createdById: { type: String, default: "", index: true },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true, collection: "notifications" }
);

NotificationSchema.index({ createdAt: -1 });

const NotificationReadSchema = new mongoose.Schema(
  {
    notificationId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    readAt: { type: Date, default: Date.now },
  },
  { timestamps: false, collection: "notification_reads" }
);

NotificationReadSchema.index({ notificationId: 1, userId: 1 }, { unique: true });

export type NotificationAttrs = InferSchemaType<typeof NotificationSchema>;
export type NotificationDocument = HydratedDocument<NotificationAttrs>;
type NotificationModel = Model<NotificationAttrs>;

export type NotificationReadAttrs = InferSchemaType<typeof NotificationReadSchema>;
type NotificationReadModel = Model<NotificationReadAttrs>;

export const Notification = (mongoose.models.Notification ||
  mongoose.model("Notification", NotificationSchema)) as NotificationModel;

export const NotificationRead = (mongoose.models.NotificationRead ||
  mongoose.model("NotificationRead", NotificationReadSchema)) as NotificationReadModel;
