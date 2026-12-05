const mongoose = require("mongoose");
const Item = require("../schemas/products");
const { saveImage, removeImage } = require("../utils/imageStorage");

const MAX_IMAGES = 8;
const TEXT_FIELDS = [
  "name", "category", "brand", "description", "color", "material", "capacity",
  "screenSize", "processor", "RAM", "batteryLife", "waterResistance", "storage",
];
const isId = (id) => mongoose.isValidObjectId(id);
const toBool = (v) => v === true || v === "true" || v === "1" || v === "on";
const httpError = (status, message) => Object.assign(new Error(message), { status });

function parseList(v) {
  if (Array.isArray(v)) return v;
  if (typeof v !== "string" || !v.trim()) return [];
  try {
    const parsed = JSON.parse(v);
    if (Array.isArray(parsed)) return parsed;
  } catch { /* fall through to newline split */ }
  return v.split("\n");
}

function slugify(text) {
  return String(text).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-").slice(0, 80) || "item";
}

async function uniqueSlug(name, ignoreId) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; await Item.exists({ slug, ...(ignoreId && { _id: { $ne: ignoreId } }) }); i++) slug = `${base}-${i}`;
  return slug;
}

// Validates + normalises the (multipart) body. Everything arrives as strings, so numbers/booleans/lists are parsed here.
function readProductInput(body, { partial = false } = {}) {
  const errors = [];
  const data = {};

  for (const f of TEXT_FIELDS) if (body[f] !== undefined) data[f] = String(body[f]).trim();
  for (const f of ["name", "category", "brand", "description"]) {
    if ((!partial || body[f] !== undefined) && !data[f]) errors.push(`${f} is required`);
  }
  if (data.name && data.name.length > 140) errors.push("name must be 140 characters or fewer");

  if (!partial || body.price !== undefined) {
    const price = Number(body.price);
    if (body.price === "" || body.price === undefined || !Number.isFinite(price) || price < 0) errors.push("price must be a valid number");
    else data.price = Math.round(price * 100) / 100;
  }
  if (!partial || body.countInStock !== undefined) {
    const stock = Number(body.countInStock);
    if (body.countInStock === "" || body.countInStock === undefined || !Number.isInteger(stock) || stock < 0) errors.push("stock must be a whole number (0 or more)");
    else data.countInStock = stock;
  }
  if (body.compareAtPrice !== undefined) {
    if (body.compareAtPrice === "" || body.compareAtPrice === null) data.compareAtPrice = null;
    else {
      const was = Number(body.compareAtPrice);
      if (!Number.isFinite(was) || was < 0) errors.push("compare-at price must be a valid number");
      else if (data.price !== undefined && was <= data.price) errors.push("compare-at price must be higher than the price");
      else data.compareAtPrice = Math.round(was * 100) / 100;
    }
  }
  if (body.keyFeatures !== undefined) {
    data.keyFeatures = parseList(body.keyFeatures).map((s) => String(s).trim()).filter(Boolean).slice(0, 12);
  }
  if (body.featured !== undefined) data.featured = toBool(body.featured);
  return { errors, data };
}

/* ------------------------------- public ------------------------------- */

async function listProducts(req, res, next) {
  try {
    const items = await Item.find().sort({ _id: -1 }).lean(); // newest first
    res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json(items);
  } catch (err) { next(err); }
}

async function getProduct(req, res, next) {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: "Product not found" });
    const item = await Item.findById(req.params.id).lean();
    if (!item) return res.status(404).json({ message: "Product not found" });
    res.json(item);
  } catch (err) { next(err); }
}

/* -------------------------------- admin -------------------------------- */

async function createProduct(req, res, next) {
  const saved = [];
  try {
    const { errors, data } = readProductInput(req.body);
    const files = req.files || [];
    if (!files.length) errors.push("At least one product image is required");
    if (errors.length) return res.status(400).json({ message: errors[0], errors });

    for (const f of files) saved.push(await saveImage(f));
    const item = await Item.create({
      ...data,
      slug: await uniqueSlug(data.name),
      image: saved[0].image,
      thumbnail: saved[0].thumbnail,
      images: saved.map((s) => s.image),
    });
    res.status(201).json(item);
  } catch (err) {
    await Promise.all(saved.map((s) => removeImage(s.image)));
    next(err);
  }
}

async function updateProduct(req, res, next) {
  const saved = new Map(); // "new:<index>" -> { image, thumbnail }
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: "Product not found" });
    const product = await Item.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });

    const { errors, data } = readProductInput(req.body, { partial: true });
    if (data.compareAtPrice && (data.price ?? product.price) >= data.compareAtPrice) errors.push("compare-at price must be higher than the price");

    const files = req.files || [];
    const existing = product.images?.length ? product.images : [product.image];

    // imageOrder = ordered list of existing paths and "new:<n>" tokens (n indexes the uploaded files). The first becomes the primary image.
    let order;
    try {
      order = req.body.imageOrder ? JSON.parse(req.body.imageOrder) : [...existing, ...files.map((_, i) => `new:${i}`)];
    } catch { throw httpError(400, "imageOrder must be valid JSON"); }
    order = [...new Set(Array.isArray(order) ? order : [])];
    for (const token of order) {
      const isNew = /^new:\d+$/.test(token) && Number(token.slice(4)) < files.length;
      if (!isNew && !existing.includes(token)) errors.push("Unknown image reference");
    }
    if (!order.length) errors.push("A product needs at least one image");
    if (order.length > MAX_IMAGES) errors.push(`A product can have at most ${MAX_IMAGES} images`);
    if (errors.length) return res.status(400).json({ message: errors[0], errors });

    for (const token of order) {
      if (token.startsWith("new:")) saved.set(token, await saveImage(files[Number(token.slice(4))]));
    }
    const final = order.map((t) => (t.startsWith("new:") ? saved.get(t).image : t));
    const primary = final[0];
    const thumbnail = [...saved.values()].find((s) => s.image === primary)?.thumbnail ?? (primary === product.image ? product.thumbnail : "");

    product.set({ ...data, images: final, image: primary, thumbnail }); // slug deliberately unchanged: stable URLs & cart keys
    await product.save();
    await Promise.all(existing.filter((p) => !final.includes(p)).map(removeImage));
    res.json(product);
  } catch (err) {
    await Promise.all([...saved.values()].map((s) => removeImage(s.image)));
    next(err);
  }
}

async function deleteProduct(req, res, next) {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ message: "Product not found" });
    const item = await Item.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: "Product not found" });
    await Promise.all([...(item.images?.length ? item.images : [item.image])].map(removeImage));
    res.json({ message: "Product deleted" });
  } catch (err) { next(err); }
}

// Legacy alias kept so old clients don't 404; it is now admin-only (it used to be open to the public).
const legacyAddItem = createProduct;

module.exports = {
  listProducts, getProduct, createProduct, updateProduct, deleteProduct, legacyAddItem,
  // kept for backwards compatibility with the original export names
  getitems: listProducts,
};
