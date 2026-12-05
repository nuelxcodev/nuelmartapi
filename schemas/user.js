const mongoose = require("mongoose");
const { Schema } = require("mongoose");

const userSchema = new Schema({
  username: { type: mongoose.SchemaTypes.String, required: true },
  email: { type: mongoose.SchemaTypes.String, required: true, unique: true },
  password: { type: mongoose.SchemaTypes.String, required: true },
  token: { type: mongoose.SchemaTypes.String },
  // Existing users have no role stored and default to "customer". Promote with `npm run make-admin -- you@mail.com`
  // or list the address in ADMIN_EMAILS.
  role: { type: String, enum: ["customer", "admin"], default: "customer" },
});

module.exports = mongoose.model("Users", userSchema);
