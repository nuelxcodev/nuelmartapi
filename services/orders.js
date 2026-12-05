const Order = require("../schemas/order");
const Item = require("../schemas/products");
const { sendMail } = require("../utils/mailer");

const money = (n) => `$${Number(n).toFixed(2)}`;

function confirmationEmail(order) {
  const rows = order.items
    .map((i) => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">${i.name} × ${i.quantity}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${money(i.price * i.quantity)}</td></tr>`)
    .join("");
  const a = order.shippingAddress || {};
  return `<div style="font-family:Georgia,serif;max-width:560px;margin:auto;color:#111">
    <h1 style="font-weight:500;letter-spacing:.2em;text-align:center">NUELMART</h1>
    <p>Thank you${a.firstName ? `, ${a.firstName}` : ""}. Your order <strong>#${String(order._id).slice(-8).toUpperCase()}</strong> is confirmed.</p>
    <table style="width:100%;border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">${rows}
      <tr><td style="padding-top:12px">Shipping</td><td style="text-align:right;padding-top:12px">${order.shippingFee ? money(order.shippingFee) : "Complimentary"}</td></tr>
      <tr><td><strong>Total</strong></td><td style="text-align:right"><strong>${money(order.total)}</strong></td></tr>
    </table>
    <p style="font-family:Arial,sans-serif;font-size:13px;color:#555">Shipping to: ${[a.address, a.city, a.state, a.zipCode, a.country].filter(Boolean).join(", ")}</p>
  </div>`;
}

/**
 * Idempotent: the first caller (browser confirm OR Stripe webhook) flips pending -> paid and runs the side effects;
 * any later caller just receives the current order.
 */
async function fulfillPaidOrder(orderId) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, status: "pending" },
    { status: "paid", paidAt: new Date() },
    { new: true }
  );
  if (!order) return Order.findById(orderId);

  await Promise.all(
    order.items.map((i) =>
      Item.updateOne({ _id: i.product, countInStock: { $gte: i.quantity } }, { $inc: { countInStock: -i.quantity } })
    )
  );
  try {
    await sendMail({ from: process.env.MAILER_EMAIL, to: order.email, subject: `Your Nuelmart order #${String(order._id).slice(-8).toUpperCase()}`, html: confirmationEmail(order) });
  } catch (err) {
    console.error("Order confirmation email failed:", err.message); // never fail an order because of email
  }
  return order;
}

module.exports = { fulfillPaidOrder };
