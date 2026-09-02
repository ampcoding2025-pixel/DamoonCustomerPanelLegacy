import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose";

export const SETTINGS_KEY = "panel";

const PanelSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: SETTINGS_KEY, unique: true },
    registrationEnabled: { type: Boolean, default: true },
    didarApiKey: { type: String, trim: true, default: "", select: false },
    didarLastSyncAt: { type: Date, default: null },
    didarLastSyncCount: { type: Number, default: 0, min: 0 },
    didarCompanyLastSyncAt: { type: Date, default: null },
    didarCompanyLastSyncCount: { type: Number, default: 0, min: 0 },
    didarCustomerLastSyncAt: { type: Date, default: null },
    didarCustomerLastSyncCount: { type: Number, default: 0, min: 0 },
    didarProductLastSyncAt: { type: Date, default: null },
    didarProductLastSyncCount: { type: Number, default: 0, min: 0 },
    didarDealLastSyncAt: { type: Date, default: null },
    didarDealLastSyncCount: { type: Number, default: 0, min: 0 },
    sepidarApiUrl: { type: String, trim: true, default: "" },
    sepidarApiKey: { type: String, trim: true, default: "", select: false },
    sepidarApiPassword: { type: String, trim: true, default: "", select: false },
    sepidarUserToken: { type: String, trim: true, default: "", select: false },
    baleBotToken: { type: String, trim: true, default: "", select: false },
    baleSupportChatId: { type: String, trim: true, default: "" },
    baleWebhookSecret: { type: String, trim: true, default: "", select: false },
    baleUpdateOffset: { type: Number, default: 0, min: 0 },
    smsEnabled: { type: Boolean, default: false },
    smsProvider: { type: String, trim: true, default: "ghasedak" },
    smsApiKey: { type: String, trim: true, default: "", select: false },
    smsApiSecret: { type: String, trim: true, default: "", select: false },
    smsSenderLine: { type: String, trim: true, default: "" },
    debugModeEnabled: { type: Boolean, default: false },
    debugSections: {
      purchase: { type: Boolean, default: false },
      expert: { type: Boolean, default: false },
      sync: { type: Boolean, default: false },
      news: { type: Boolean, default: false },
      developer: { type: Boolean, default: false },
    },
  },
  { timestamps: true, collection: "panel_settings" }
);

export type PanelSettingsAttrs = InferSchemaType<typeof PanelSettingsSchema>;
export type PanelSettingsDocument = HydratedDocument<PanelSettingsAttrs>;
type PanelSettingsModel = Model<PanelSettingsAttrs>;

export const PanelSettings = (mongoose.models.PanelSettings ||
  mongoose.model("PanelSettings", PanelSettingsSchema)) as PanelSettingsModel;
