const { Router } = require("express");
const rateLimit = require("express-rate-limit");

const config = require("../config");
const { register, login, resetpassword_link, resetpassword_validate } = require("../controllers/auth.js");
const { OTPverification, resendotp } = require("../controllers/opt.js");
const { checkOutItems } = require("../controllers/stripe.js");
const { confirmOrder, myOrders, adminListOrders, adminUpdateOrderStatus } = require("../controllers/orders.js");
const { listProducts, getProduct, createProduct, updateProduct, deleteProduct, legacyAddItem } = require("../controllers/items.js");
const { subscribe, contact, adminMessages, adminMarkRead, adminSubscribers } = require("../controllers/forms.js");
const { stats } = require("../controllers/admin.js");
const { requireAuth, requireAdmin } = require("../middleware/auth.js");
const { uploadProductImages } = require("../middleware/upload.js");

const router = Router();

const limiter = (windowMinutes, max) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many requests. Please try again shortly." },
  });
const authLimiter = limiter(15, 30);
const formLimiter = limiter(60, 10);

const admin = [requireAuth, requireAdmin];

/* ------------------------------ public ------------------------------ */
router.get("/health", (req, res) => res.json({ ok: true }));
router.get("/config", (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({ shipping: config.shipping, currency: config.currency });
});

// authentication
router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/reset-password-link", authLimiter, resetpassword_link);
router.post("/reset-password-verification", authLimiter, resetpassword_validate);

// OTP
router.post("/Otpverification", authLimiter, OTPverification);
router.post("/resendOTP", authLimiter, resendotp);

// catalogue (read-only). `/getitem` is the original endpoint and keeps working.
router.get("/getitem", listProducts);
router.get("/products", listProducts);
router.get("/products/:id", getProduct);

// lead capture
router.post("/newsletter", formLimiter, subscribe);
router.post("/contact", formLimiter, contact);

/* ------------------------------ customer ------------------------------ */
router.post("/checkout", requireAuth, checkOutItems);
router.post("/orders/confirm", requireAuth, confirmOrder);
router.get("/orders/mine", requireAuth, myOrders);

/* -------------------------------- admin -------------------------------- */
router.get("/admin/stats", admin, stats);

router.post("/admin/products", admin, uploadProductImages, createProduct);
router.put("/admin/products/:id", admin, uploadProductImages, updateProduct);
router.delete("/admin/products/:id", admin, deleteProduct);
router.post("/additem", admin, uploadProductImages, legacyAddItem); // legacy path, now admin-only

router.get("/admin/orders", admin, adminListOrders);
router.patch("/admin/orders/:id/status", admin, adminUpdateOrderStatus);

router.get("/admin/messages", admin, adminMessages);
router.patch("/admin/messages/:id", admin, adminMarkRead);
router.get("/admin/subscribers", admin, adminSubscribers);

module.exports = router;
