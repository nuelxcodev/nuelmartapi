require("dotenv").config();
const path = require("path");

const root = path.join(__dirname, "..");
const list = (v) => (v || "").split(",").map((s) => s.trim()).filter(Boolean);
const num = (v, fallback) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) ? n : fallback;
};

module.exports = {
  env: process.env.NODE_ENV || "development",
  port: num(process.env.PORT, 5000),

  // NOTE: CLEINT_URL (sic) is the variable name the original project used. Both spellings are supported.
  clientUrls: list(process.env.CLIENT_URL || process.env.CLEINT_URL),

  jwtSecret: process.env.SECRET_JWT_KEY,
  adminEmails: list(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase()),

  // Bundled product images (committed to git) and runtime uploads (mount a persistent disk here in production).
  legacyImageDir: path.join(root, "public", "images"),
  uploadDir: process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(root, "uploads"),

  // Single source of truth for pricing rules – the storefront reads these via GET /api/config.
  shipping: {
    flatFee: num(process.env.SHIPPING_FLAT_FEE, 20),
    freeThreshold: num(process.env.FREE_SHIPPING_THRESHOLD, 500),
  },
  currency: "usd",

  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  },
};
