const mongoose = require("mongoose");
const Order = require("../schemas/order");
const { stripe } = require("./stripe");
const { fulfillPaidOrder } = require("../services/orders");

const shape = (o) => ({
  id: o._id, number: String(o._id).slice(-8).toUpperCase(), status: o.status, items: o.items,
  subtotal: o.subtotal, shippingFee: o.shippingFee, total: o.total, shippingAddress: o.shippingAddress,
  email: o.email, createdAt: o.createdAt, paidAt: o.paidAt,
});

/** POST /api/orders/confirm { orderId } – called by the browser right after Stripe says "succeeded". */
async function confirmOrder(req, res, next) {
  try {
    const { orderId } = req.body || {};
    if (!mongoose.isValidObjectId(orderId)) return res.status(400).json({ message: "Invalid order." });
    const order = await Order.findOne({ _id: orderId, user: req.user._id });
    if (!order) return res.status(404).json({ message: "Order not found." });

    if (order.status === "pending") {
      const intent = await stripe().paymentIntents.retrieve(order.paymentIntentId); // never trust the browser's word
      if (intent.status !== "succeeded") return res.status(409).json({ message: "Payment has not completed yet.", status: intent.status });
      return res.json({ order: shape(await fulfillPaidOrder(order._id)) });
    }
    res.json({ order: shape(order) });
  } catch (err) { next(err); }
}

async function myOrders(req, res, next) {
  try {
    const orders = await Order.find({ user: req.user._id, status: { $ne: "pending" } }).sort({ createdAt: -1 }).limit(50).lean();
    res.json(orders.map(shape));
  } catch (err) { next(err); }
}

/* -------------------------------- admin -------------------------------- */

const STATUSES = ["paid", "processing", "shipped", "delivered", "cancelled"];

async function adminListOrders(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const filter = STATUSES.includes(req.query.status) ? { status: req.query.status } : { status: { $ne: "pending" } };
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Order.countDocuments(filter),
    ]);
    res.json({ orders: orders.map(shape), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) { next(err); }
}

async function adminUpdateOrderStatus(req, res, next) {
  try {
    const { status } = req.body || {};
    if (!STATUSES.includes(status)) return res.status(400).json({ message: "Invalid status." });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Order not found." });
    const order = await Order.findOneAndUpdate({ _id: req.params.id, status: { $ne: "pending" } }, { status }, { new: true });
    if (!order) return res.status(404).json({ message: "Order not found." });
    res.json(shape(order));
  } catch (err) { next(err); }
}

module.exports = { confirmOrder, myOrders, adminListOrders, adminUpdateOrderStatus };
