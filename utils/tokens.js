const jwt = require("jsonwebtoken");
const config = require("../config");

const isAdminUser = (user) =>
  !!user &&
  (user.role === "admin" || config.adminEmails.includes(String(user.email).toLowerCase()));

// A fresh token is issued on every login / verification (the old code re-sent a stored, possibly expired, token).
const signToken = (user) =>
  jwt.sign({ email: user.email, id: String(user._id) }, config.jwtSecret, { expiresIn: "7d" });

const publicUser = (user) => ({
  id: String(user._id),
  email: user.email,
  username: user.username,
  role: isAdminUser(user) ? "admin" : "customer",
});

module.exports = { isAdminUser, signToken, publicUser };
