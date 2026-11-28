import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    items: { type: Array, required: true },
    amount: { type: Number, required: true },
    amountPaise: { type: Number, required: true },
    address: { type: Object, required: true },
    status: {
      type: String,
      enum: ["Food Processing", "Out for delivery", "Delivered"],
      default: "Food Processing",
    },
    date: { type: Date, default: Date.now },
    payment: { type: Boolean, default: false },
    paymentMode: { type: String, enum: ["demo", "stripe"], required: true },
    paymentStatus: {
      type: String,
      enum: ["demo", "pending", "paid"],
      required: true,
    },
    checkoutSessionId: { type: String },
  },
  { strict: true },
);
schema.index(
  { checkoutSessionId: 1 },
  {
    unique: true,
    partialFilterExpression: { checkoutSessionId: { $type: "string" } },
  },
);
export default mongoose.models.order || mongoose.model("order", schema);
