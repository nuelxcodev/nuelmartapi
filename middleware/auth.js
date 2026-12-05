const jwt = require("jsonwebtoken");
const config = require("../config");
const User = require("../schemas/user");
const { isAdminUser } = require("../utils/tokens");

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Please sign in to continue." });

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await User.findOne({ email: payload.email }).select("-password");
    // `token` on the user document doubles as the "email verified" flag (existing behaviour).
    if (!user || !user.token) return res.status(401).json({ message: "Account not found or not verified." });
    req.user = user;
    req.isAdmin = isAdminUser(user);
    next();
  } catch (err) {
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }
}

function requireAdmin(req, res, next) {
  if (!req.isAdmin) return res.status(403).json({ message: "Administrator access required." });
  next();
}

module.exports = { requireAuth, requireAdmin };
