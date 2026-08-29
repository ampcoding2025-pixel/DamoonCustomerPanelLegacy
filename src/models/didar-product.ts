import mongoose, { type HydratedDocument, type Model } from "mongoose";
import type { DidarRecord } from "./didar-user";

const DidarProductSchema = new mongoose.Schema(
  {
    Id: { type: String, required: true, unique: true, sparse: true, index: true },
    Title: { type: String, index: true },
    Code: { type: String, index: true },
    source: { type: String, index: true },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "products", strict: false, strictQuery: false, minimize: false }
);

type DidarProductModel = Model<DidarRecord>;

export type DidarProductDocument = HydratedDocument<DidarRecord>;

export const DidarProduct = (mongoose.models.DidarProduct ||
  mongoose.model("DidarProduct", DidarProductSchema)) as DidarProductModel;
