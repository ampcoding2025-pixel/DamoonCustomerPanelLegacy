import mongoose, { type HydratedDocument, type InferSchemaType, type Model } from "mongoose";

export const PAYMENT_METHODS = ["cheque", "deposit"] as const;
export const PAYMENT_STATUSES = ["pending", "verified", "rejected"] as const;

/** A payment the customer reports (cheque or bank deposit receipt) for staff to verify. */
const CustomerPaymentSchema = new mongoose.Schema(
  {
    customerMongoId: { type: String, required: true, index: true },
    customerDidarId: { type: String, default: "" },
    customerName: { type: String, default: "" },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    amount: { type: Number, required: true, min: 1 },
    /** Deposit date, or the cheque's due date. */
    paidAt: { type: Date, required: true },
    paidAtLabel: { type: String, default: "" },
    dealId: { type: String, default: "" },
    dealTitle: { type: String, default: "" },
    bank: { type: String, default: "" },
    // Bank deposit receipt
    trackingCode: { type: String, default: "" },
    depositorName: { type: String, default: "" },
    // Cheque
    sayadId: { type: String, default: "" },
    chequeNumber: { type: String, default: "" },
    branch: { type: String, default: "" },
    issuerName: { type: String, default: "" },
    note: { type: String, default: "" },
    status: { type: String, enum: PAYMENT_STATUSES, default: "pending", index: true },
    reviewNote: { type: String, default: "" },
    reviewedBy: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "customer_payments" }
);

export type CustomerPaymentAttrs = InferSchemaType<typeof CustomerPaymentSchema>;
export type CustomerPaymentDocument = HydratedDocument<CustomerPaymentAttrs>;
type CustomerPaymentModel = Model<CustomerPaymentAttrs>;

export const CustomerPayment = (mongoose.models.CustomerPayment ||
  mongoose.model("CustomerPayment", CustomerPaymentSchema)) as CustomerPaymentModel;
