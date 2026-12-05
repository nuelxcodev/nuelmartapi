const Stripe = require("stripe");
const mongoose = require("mongoose");
const config = require("../config");
const Item = require("../schemas/products");
const Order = require("../schemas/order");
const { priceCart } = require("../utils/pricing");
const { fulfillPaidOrder } = require("../services/orders");

let stripeClient;
const stripe = () => (stripeClient ||= new Stripe(config.stripe.secretKey));

const REQUIRED_ADDRESS = ["firstName", "lastName", "phone", "address", "city", "state", "zipCode", "country"];

function readAddress(input = {}) {
  const address = {};
  for (const key of REQUIRED_ADDRESS) address[key] = String(input[key] ?? "").trim().slice(0, 200);
  const missing = REQUIRED_ADDRESS.filter((k) => !address[k]);
  return { address, missing };
}

/**
 * POST /api/checkout  (auth)  body: { items: [{ id, quantity }], shipping: {...} }
 * Prices are ALWAYS taken from the database – the client can no longer choose what it pays.
 */
async function checkOutItems(req, res, next) {
  try {
    if (!config.stripe.secretKey) return res.status(500).json({ message: "Payments are not configured." });

    const { items, shipping } = req.body || {};
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: "Your bag is empty." });

    const { address, missing } = readAddress(shipping);
    if (missing.length) return res.status(400).json({ message: `Missing shipping details: ${missing.join(", ")}` });

    const wanted = new Map();
    for (const it of items) {
      const qty = Number(it?.quantity);
      if (!mongoose.isValidObjectId(it?.id) || !Number.isInteger(qty) || qty < 1 || qty > 99) {
        return res.status(400).json({ message: "Invalid item in bag." });
      }
      wanted.set(String(it.id), (wanted.get(String(it.id)) || 0) + qty);
    }

    const products = await Item.find({ _id: { $in: [...wanted.keys()] } }).lean();
    const lines = [];
    for (const [id, quantity] of wanted) {
      const p = products.find((x) => String(x._id) === id);
      if (!p) return res.status(409).json({ message: "An item in your bag is no longer available." });
      if (p.countInStock < quantity) {
        return res.status(409).json({ message: p.countInStock ? `Only ${p.countInStock} of “${p.name}” left in stock.` : `“${p.name}” is out of stock.` });
      }
      lines.push({ product: p._id, name: p.name, slug: p.slug, image: p.thumbnail || p.image, price: p.price, quantity });
    }

    const pricing = priceCart(lines);
    if (pricing.totalCents < 50) return res.status(400).json({ message: "Order total is too small." });

    // Housekeeping: abandoned checkouts older than an hour are not orders.
    await Order.deleteMany({ user: req.user._id, status: "pending", createdAt: { $lt: new Date(Date.now() - 3600e3) } });

    const order = await Order.create({
      user: req.user._id, email: req.user.email, items: lines,
      subtotal: pricing.subtotal, shippingFee: pricing.shippingFee, total: pricing.total,
      currency: config.currency, shippingAddress: address,
    });

    const intent = await stripe().paymentIntents.create({
      amount: pricing.totalCents,
      currency: config.currency,
      payment_method_types: ["card"],
      receipt_email: req.user.email,
      metadata: { orderId: String(order._id), email: req.user.email },
    });
    order.paymentIntentId = intent.id;
    await order.save();

    res.status(200).json({
      clientSecret: intent.client_secret,
      orderId: order._id,
      pricing: { subtotal: pricing.subtotal, shippingFee: pricing.shippingFee, total: pricing.total },
    });
  } catch (err) {
    console.error("Checkout error:", err.message);
    next(Object.assign(err, { status: err.status || 500, message: "We couldn't start your payment. Please try again." }));
  }
}

/** Stripe -> server. Guarantees fulfilment even if the customer closes the tab right after paying. */
async function stripeWebhook(req, res) {
  if (!config.stripe.webhookSecret) return res.status(501).send("Webhook not configured");
  let event;
  try {
    event = stripe().webhooks.constructEvent(req.body, req.headers["stripe-signature"], config.stripe.webhookSecret);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  try {
    if (event.type === "payment_intent.succeeded") {
      const orderId = event.data.object.metadata?.orderId;
      if (mongoose.isValidObjectId(orderId)) await fulfillPaidOrder(orderId);
    }
    res.json({ received: true });
  } catch (err) {
    console.error("Webhook handling failed:", err);
    res.status(500).send("Webhook handler failed"); // Stripe will retry
  }
}

module.exports = { checkOutItems, stripeWebhook, stripe };
