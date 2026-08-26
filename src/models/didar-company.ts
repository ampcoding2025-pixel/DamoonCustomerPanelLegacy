import mongoose, { type HydratedDocument, type Model } from "mongoose";
import type { DidarRecord } from "./didar-user";

const DidarCompanySchema = new mongoose.Schema(
  {
    Id: { type: String, required: true, unique: true, sparse: true, index: true },
    DisplayName: { type: String, index: true },
    CompanyName: { type: String, index: true },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "companies", strict: false, strictQuery: false, minimize: false }
);

type DidarCompanyModel = Model<DidarRecord>;

export type DidarCompanyDocument = HydratedDocument<DidarRecord>;

export const DidarCompany = (mongoose.models.DidarCompany ||
  mongoose.model("DidarCompany", DidarCompanySchema)) as DidarCompanyModel;
