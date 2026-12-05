// Usage: npm run make-admin -- someone@example.com        (add --revoke to demote)
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../schemas/user");

(async () => {
  const email = process.argv[2];
  const revoke = process.argv.includes("--revoke");
  if (!email) { console.error("Usage: npm run make-admin -- <email> [--revoke]"); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI);
  const res = await User.updateOne({ email }, { role: revoke ? "customer" : "admin" });
  console.log(res.matchedCount ? `${email} is now ${revoke ? "a customer" : "an admin"}.` : `No user found with email ${email}.`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
