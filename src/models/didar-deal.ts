import mongoose, { type HydratedDocument, type Model } from "mongoose";
import type { DidarRecord } from "./didar-user";

const DidarDealSchema = new mongoose.Schema(
  {
    Id: { type: String, required: true, unique: true, sparse: true, index: true },
    Title: { type: String, index: true },
    Code: { type: String, index: true },
    Status: { type: mongoose.Schema.Types.Mixed, index: true },
    PersonName: { type: String, index: true },
    CompanyName: { type: String, index: true },
    OwnerName: { type: String, index: true },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "deals", strict: false, strictQuery: false, minimize: false }
);

type DidarDealModel = Model<DidarRecord>;

export type DidarDealDocument = HydratedDocument<DidarRecord>;

export const DidarDeal = (mongoose.models.DidarDeal || mongoose.model("DidarDeal", DidarDealSchema)) as DidarDealModel;
