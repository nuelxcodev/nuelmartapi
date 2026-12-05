const Item = require("../schemas/products");
const Order = require("../schemas/order");
const User = require("../schemas/user");
const { Subscriber, Message } = require("../schemas/lead");

const REVENUE = ["paid", "processing", "shipped", "delivered"];
const DAYS = 14;

async function stats(req, res, next) {
  try {
    const since = new Date(Date.now() - (DAYS - 1) * 864e5);
    since.setHours(0, 0, 0, 0);

    const [products, lowStock, outOfStock, totals, byStatus, daily, recent, top, customers, subscribers, unread] = await Promise.all([
      Item.countDocuments(),
      Item.find({ countInStock: { $gt: 0, $lte: 5 } }).sort({ countInStock: 1 }).limit(6).select("name countInStock image thumbnail").lean(),
      Item.countDocuments({ countInStock: 0 }),
      Order.aggregate([{ $match: { status: { $in: REVENUE } } }, { $group: { _id: null, revenue: { $sum: "$total" }, orders: { $sum: 1 } } }]),
      Order.aggregate([{ $match: { status: { $ne: "pending" } } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      Order.aggregate([
        { $match: { status: { $in: REVENUE }, createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, revenue: { $sum: "$total" }, orders: { $sum: 1 } } },
      ]),
      Order.find({ status: { $ne: "pending" } }).sort({ createdAt: -1 }).limit(6).lean(),
      Order.aggregate([
        { $match: { status: { $in: REVENUE } } }, { $unwind: "$items" },
        { $group: { _id: "$items.product", name: { $first: "$items.name" }, image: { $first: "$items.image" }, units: { $sum: "$items.quantity" }, revenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } } } },
        { $sort: { units: -1 } }, { $limit: 5 },
      ]),
      User.countDocuments(),
      Subscriber.countDocuments(),
      Message.countDocuments({ read: false }),
    ]);

    const map = new Map(daily.map((d) => [d._id, d]));
    const series = Array.from({ length: DAYS }, (_, i) => {
      const d = new Date(since.getTime() + i * 864e5);
      const key = d.toISOString().slice(0, 10);
      return { date: key, revenue: map.get(key)?.revenue || 0, orders: map.get(key)?.orders || 0 };
    });

    res.json({
      revenue: totals[0]?.revenue || 0,
      orders: totals[0]?.orders || 0,
      averageOrder: totals[0] ? totals[0].revenue / totals[0].orders : 0,
      products, outOfStock, lowStock, customers, subscribers, unreadMessages: unread,
      byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
      series, top,
      recent: recent.map((o) => ({ id: o._id, number: String(o._id).slice(-8).toUpperCase(), email: o.email, total: o.total, status: o.status, createdAt: o.createdAt })),
    });
  } catch (err) { next(err); }
}

module.exports = { stats };
