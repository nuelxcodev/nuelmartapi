const mongoose = require("mongoose");
const { Subscriber, Message } = require("../schemas/lead");
const { sendMail } = require("../utils/mailer");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function subscribe(req, res, next) {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 200) return res.status(400).json({ message: "Please enter a valid email address." });
    await Subscriber.updateOne({ email }, { $setOnInsert: { email } }, { upsert: true });
    res.status(201).json({ message: "Welcome to the Nuelmart list." }); // identical reply for new & existing – no enumeration
  } catch (err) { next(err); }
}

async function contact(req, res, next) {
  try {
    const name = String(req.body?.name || "").trim().slice(0, 120);
    const email = String(req.body?.email || "").trim().slice(0, 200);
    const message = String(req.body?.message || "").trim().slice(0, 4000);
    if (!name || !EMAIL.test(email) || message.length < 5) return res.status(400).json({ message: "Please complete all fields." });
    await Message.create({ name, email, message });
    if (process.env.MAILER_EMAIL) {
      sendMail({ from: process.env.MAILER_EMAIL, to: process.env.MAILER_EMAIL, replyTo: email, subject: `New enquiry from ${name}`, text: message }).catch(() => {});
    }
    res.status(201).json({ message: "Thank you – our concierge team will reply shortly." });
  } catch (err) { next(err); }
}

async function adminMessages(req, res, next) {
  try { res.json(await Message.find().sort({ createdAt: -1 }).limit(200).lean()); } catch (err) { next(err); }
}
async function adminMarkRead(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Not found" });
    const m = await Message.findByIdAndUpdate(req.params.id, { read: req.body?.read !== false }, { new: true });
    m ? res.json(m) : res.status(404).json({ message: "Not found" });
  } catch (err) { next(err); }
}
async function adminSubscribers(req, res, next) {
  try { res.json(await Subscriber.find().sort({ createdAt: -1 }).limit(500).lean()); } catch (err) { next(err); }
}

module.exports = { subscribe, contact, adminMessages, adminMarkRead, adminSubscribers };
