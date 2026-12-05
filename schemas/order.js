const mongoose = require("mongoose");
const { Schema } = mongoose;

const orderSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "Users", required: true, index: true },
    email: { type: String, required: true },
    // Snapshot of what was bought, at the price charged – later catalogue edits never rewrite history.
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: "Items", required: true },
        name: String,
        slug: String,
        image: String,
        price: Number,
        quantity: Number,
        _id: false,
      },
    ],
    subtotal: { type: Number, required: true },
    shippingFee: { type: Number, required: true },
    total: { type: Number, required: true },
    currency: { type: String, default: "usd" },
    status: {
      type: String,
      enum: ["pending", "paid", "processing", "shipped", "delivered", "cancelled"],
      default: "pending",
      index: true,
    },
    paymentIntentId: { type: String, index: true },
    paidAt: Date,
    shippingAddress: {
      firstName: String,
      lastName: String,
      phone: String,
      address: String,
      city: String,
      state: String,
      zipCode: String,
      country: String,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Orders", orderSchema);
