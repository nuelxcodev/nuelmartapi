const mongoose = require("mongoose");
const { Schema } = mongoose;

const Subscriber = mongoose.model(
  "Subscribers",
  new Schema({ email: { type: String, required: true, unique: true, lowercase: true, trim: true } }, { timestamps: true })
);

const Message = mongoose.model(
  "Messages",
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      email: { type: String, required: true, trim: true },
      message: { type: String, required: true, trim: true },
      read: { type: Boolean, default: false },
    },
    { timestamps: true }
  )
);

module.exports = { Subscriber, Message };
