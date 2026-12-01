import mongoose, { type HydratedDocument, type Model } from "mongoose";

export interface DidarRecord {
  Id: string;
  syncedAt: Date;
  [key: string]: unknown;
}

const DidarUserSchema = new mongoose.Schema(
  {
    Id: { type: String, required: true, unique: true, sparse: true, index: true },
    syncedAt: { type: Date, default: Date.now },
    baleChatId: { type: String, trim: true, default: "" },
    telegram: { type: String, trim: true, default: "" },
    whatsapp: { type: String, trim: true, default: "" },
    rubika: { type: String, trim: true, default: "" },
  },
  { timestamps: true, collection: "users", strict: false, strictQuery: false, minimize: false }
);

type DidarUserModel = Model<DidarRecord>;

export type DidarUserDocument = HydratedDocument<DidarRecord>;

export const DidarUser = (mongoose.models.DidarUser ||
  mongoose.model("DidarUser", DidarUserSchema)) as DidarUserModel;
