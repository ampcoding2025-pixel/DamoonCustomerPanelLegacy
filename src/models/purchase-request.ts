import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose";

const PurchaseItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    title: { type: String, default: "" },
    code: { type: String, default: "" },
    unit: { type: String, default: "" },
    unitPrice: { type: Number, default: 0 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const PurchaseRequestSchema = new mongoose.Schema(
  {
    customerMongoId: { type: String, required: true, index: true },
    customerDidarId: { type: String, required: true, index: true },
    didarDealId: { type: String, default: "", index: true },
    title: { type: String, required: true },
    note: { type: String, default: "" },
    status: { type: String, default: "Pending" },
    pipelineStageTitle: { type: String, default: "" },
    statusSyncedAt: { type: Date, default: null },
    baleNotifiedAt: { type: Date, default: null },
    customerRating: { type: Number, default: null, min: 1, max: 5 },
    customerReview: { type: String, default: "" },
    customerReviewAt: { type: Date, default: null },
    didarReviewActivityId: { type: String, default: "" },
    items: { type: [PurchaseItemSchema], default: [] },
    proformaDecisions: {
      type: [
        new mongoose.Schema(
          {
            quoteId: { type: String, required: true },
            decision: { type: String, enum: ["approved", "rejected"], required: true },
            note: { type: String, default: "" },
            decidedAt: { type: Date, required: true },
            didarActivityId: { type: String, default: "" },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    attachments: {
      type: [
        {
          _id: false,
          id: { type: String, required: true },
          originalName: { type: String, default: "" },
          mime: { type: String, default: "" },
          size: { type: Number, default: 0 },
          storedName: { type: String, default: "" },
          token: { type: String, default: "" },
        },
      ],
      default: [],
    },
  },
  { timestamps: true, collection: "purchase_requests" }
);

export type PurchaseRequestAttrs = InferSchemaType<typeof PurchaseRequestSchema>;
export type PurchaseRequestDocument = HydratedDocument<PurchaseRequestAttrs>;
type PurchaseRequestModel = Model<PurchaseRequestAttrs>;

export const PurchaseRequest = (mongoose.models.PurchaseRequest ||
  mongoose.model("PurchaseRequest", PurchaseRequestSchema)) as PurchaseRequestModel;
