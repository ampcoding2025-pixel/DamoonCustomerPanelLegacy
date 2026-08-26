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
    items: { type: [PurchaseItemSchema], default: [] },
  },
  { timestamps: true, collection: "purchase_requests" }
);

export type PurchaseRequestAttrs = InferSchemaType<typeof PurchaseRequestSchema>;
export type PurchaseRequestDocument = HydratedDocument<PurchaseRequestAttrs>;
type PurchaseRequestModel = Model<PurchaseRequestAttrs>;

export const PurchaseRequest = (mongoose.models.PurchaseRequest ||
  mongoose.model("PurchaseRequest", PurchaseRequestSchema)) as PurchaseRequestModel;
