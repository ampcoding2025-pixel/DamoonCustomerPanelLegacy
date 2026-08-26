import mongoose, { type HydratedDocument, type Model } from "mongoose";
import type { DidarRecord } from "./didar-user";

const DidarCustomerSchema = new mongoose.Schema(
  {
    Id: { type: String, required: true, unique: true, sparse: true, index: true },
    DisplayName: { type: String, index: true },
    FirstName: { type: String, index: true },
    LastName: { type: String, index: true },
    Email: { type: String, index: true },
    MobilePhone: { type: String, index: true },
    username: { type: String, trim: true, lowercase: true, unique: true, sparse: true, index: true },
    password: { type: String },
    passwordHash: { type: String },
    CanAccessToPanel: { type: Boolean, default: false, index: true },
    lastPanelLogin: { type: Date, default: null },
    accountProfile: { type: mongoose.Schema.Types.Mixed, default: null },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "customers", strict: false, strictQuery: false, minimize: false }
);

type DidarCustomerModel = Model<DidarRecord>;

export type DidarCustomerDocument = HydratedDocument<DidarRecord>;

export const DidarCustomer = (mongoose.models.DidarCustomer ||
  mongoose.model("DidarCustomer", DidarCustomerSchema)) as DidarCustomerModel;
