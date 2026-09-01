import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose";

const BaleMessageSchema = new mongoose.Schema(
  {
    direction: { type: String, enum: ["in", "out"], required: true },
    chatId: { type: String, trim: true, required: true },
    chatTitle: { type: String, trim: true, default: "" },
    senderName: { type: String, trim: true, default: "" },
    text: { type: String, trim: true, default: "" },
    baleUpdateId: { type: Number, default: null },
    baleMessageId: { type: Number, default: null },
    status: { type: String, enum: ["sent", "failed", "received"], default: "received" },
    error: { type: String, trim: true, default: "" },
    sentById: { type: String, trim: true, default: "" },
    sentByName: { type: String, trim: true, default: "" },
  },
  { timestamps: true, collection: "bale_messages" }
);

BaleMessageSchema.index({ createdAt: -1 });
BaleMessageSchema.index({ direction: 1, createdAt: -1 });
BaleMessageSchema.index({ status: 1, createdAt: -1 });
BaleMessageSchema.index({ chatId: 1, createdAt: -1 });
BaleMessageSchema.index({ baleUpdateId: 1 }, { unique: true, sparse: true });

export type BaleMessageAttrs = InferSchemaType<typeof BaleMessageSchema>;
export type BaleMessageDocument = HydratedDocument<BaleMessageAttrs>;
type BaleMessageModel = Model<BaleMessageAttrs>;

export const BaleMessage = (mongoose.models.BaleMessage ||
  mongoose.model("BaleMessage", BaleMessageSchema)) as BaleMessageModel;
