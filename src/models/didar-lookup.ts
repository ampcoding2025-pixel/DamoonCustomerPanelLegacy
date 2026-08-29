import mongoose, { type HydratedDocument, type Model } from "mongoose";

const DidarLookupSchema = new mongoose.Schema(
  {
    kind: { type: String, required: true, index: true },
    Id: { type: String, required: true, index: true },
    Title: { type: String, default: "" },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "didar_lookups" }
);

DidarLookupSchema.index({ kind: 1, Id: 1 }, { unique: true });

export type DidarLookupAttrs = {
  kind: string;
  Id: string;
  Title: string;
  payload: Record<string, unknown>;
  syncedAt: Date;
};

type DidarLookupModel = Model<DidarLookupAttrs>;
export type DidarLookupDocument = HydratedDocument<DidarLookupAttrs>;

export const DidarLookup = (mongoose.models.DidarLookup ||
  mongoose.model("DidarLookup", DidarLookupSchema)) as DidarLookupModel;
