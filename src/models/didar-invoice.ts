import mongoose, { type HydratedDocument, type Model } from "mongoose";
import type { DidarRecord } from "./didar-user";

const DidarInvoiceSchema = new mongoose.Schema(
  {
    Id: { type: String, required: true, unique: true, sparse: true, index: true },
    DealId: { type: String, index: true },
    documentKind: { type: String, index: true },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "didar_invoices", strict: false, strictQuery: false, minimize: false }
);

type DidarInvoiceModel = Model<DidarRecord>;

export type DidarInvoiceDocument = HydratedDocument<DidarRecord>;

export const DidarInvoice = (mongoose.models.DidarInvoice ||
  mongoose.model("DidarInvoice", DidarInvoiceSchema)) as DidarInvoiceModel;
