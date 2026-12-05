const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const cookieParser = require("cookie-parser");

const config = require("./config");
const router = require("./route/approutes.js");
const { stripeWebhook } = require("./controllers/stripe.js");
const Dbconnection = require("./utils/mongodbcon.js");

const app = express();
if (config.env === "production") app.set("trust proxy", 1); // correct client IPs for rate limiting behind a proxy

// Security + performance
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })); // cross-origin so the storefront can load /images
app.use(compression());

// CORS – CLIENT_URL may hold several comma-separated origins. With none configured (local dev) any origin is allowed.
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || !config.clientUrls.length || config.clientUrls.includes(origin)) return cb(null, true);
      cb(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true,
  })
);

// Stripe needs the raw body to verify signatures, so this route is registered BEFORE express.json().
app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), stripeWebhook);

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// Request logger (method + path only; query strings and bodies may contain secrets)
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path} by ${new Date().toLocaleString()}`);
  next();
});

// Product images served over HTTP: runtime uploads first, then the bundled catalogue images.
// Filenames never change once written, so browsers/CDNs can cache them aggressively.
const staticOptions = {
  maxAge: "30d",
  immutable: true,
  index: false,
  setHeaders: (res) => res.setHeader("Cross-Origin-Resource-Policy", "cross-origin"),
};
app.use("/images", express.static(config.uploadDir, staticOptions));
app.use("/images", express.static(config.legacyImageDir, staticOptions));

// API Routes
app.use("/api", router);

app.use((req, res) => res.status(404).json({ message: "Not found" }));

// Global error handling middleware
app.use((err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message;
  if (err.code === "LIMIT_FILE_SIZE") { status = 413; message = "Each image must be 6 MB or smaller."; }
  else if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") { status = 400; message = "You can upload up to 8 images."; }
  else if (err.name === "CastError" || err.name === "ValidationError") status = 400;
  if (status >= 500) { console.error("Server Error:", err); message = config.env === "production" ? "Something went wrong." : message; }
  res.status(status).json({ message, error: message });
});

async function startServer() {
  try {
    app.listen(config.port, () => 
      {
      console.log(`Server is running on PORT ${config.port}`));
    awaits Dbconnection();
    console.log("Database connected successfully");
  }
} catch (error) {
    console.error("Error starting server:", error);
    process.exit(1);
  }
}

startServer();
