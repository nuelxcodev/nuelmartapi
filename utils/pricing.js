const config = require("../config");

// All maths in integer cents – avoids floating point drift (e.g. 19.99 * 3).
const toCents = (n) => Math.round(Number(n) * 100);

function priceCart(lines) {
  const subtotalCents = lines.reduce((sum, l) => sum + toCents(l.price) * l.quantity, 0);
  const freeAt = toCents(config.shipping.freeThreshold);
  const shippingCents = subtotalCents === 0 || subtotalCents >= freeAt ? 0 : toCents(config.shipping.flatFee);
  return {
    subtotal: subtotalCents / 100,
    shippingFee: shippingCents / 100,
    total: (subtotalCents + shippingCents) / 100,
    totalCents: subtotalCents + shippingCents,
  };
}

module.exports = { priceCart, toCents };
