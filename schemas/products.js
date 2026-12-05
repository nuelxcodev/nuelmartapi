const mongoose = require("mongoose");
const { Schema } = require("mongoose");

const itemSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true },
    category: { type: String, required: true, trim: true },
    brand: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    // Optional "was" price – when higher than `price` the storefront shows a sale badge.
    compareAtPrice: { type: Number, min: 0 },
    countInStock: { type: Number, required: true, min: 0 },

    // `image` stays the primary image (backwards compatible); `images` is the full ordered gallery.
    // Values are server-relative paths such as "/images/p-abc.webp" and are served over HTTP by this API.
    image: { type: String, required: true },
    thumbnail: { type: String },
    images: { type: [String], default: undefined },

    keyFeatures: { type: [String], default: [] },
    description: { type: String, required: true },
    featured: { type: Boolean, default: false },

    color: String,
    material: String,
    capacity: String,
    screenSize: String,
    storage: Schema.Types.Mixed,
    processor: String,
    RAM: String,
    batteryLife: String,
    waterResistance: String,
    rating: Number,
    numReview: Number,
  },
  { timestamps: true }
);

itemSchema.index({ category: 1 });
itemSchema.index({ featured: 1 });

module.exports = mongoose.model("Items", itemSchema);
