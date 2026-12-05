// Audits every product's image path against the files this server actually serves.
//   npm run check-images            -> report only
//   npm run check-images -- --write -> also normalise paths ("images/x.jpg", "./public/images/x.jpg" -> "/images/x.jpg")
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const config = require("../config");
const Item = require("../schemas/products");

const exists = (publicPath) => {
  const name = decodeURIComponent(path.basename(publicPath));
  return [config.uploadDir, config.legacyImageDir].some((d) => fs.existsSync(path.join(d, name)));
};
const normalise = (p) => {
  if (!p || /^https?:\/\//i.test(p)) return p;
  let out = p.replace(/^\.?\/?(public\/)?/, "/");
  return out.startsWith("/images/") ? out : `/images/${path.basename(out)}`;
};

(async () => {
  const write = process.argv.includes("--write");
  await mongoose.connect(process.env.MONGO_URI);
  let fixed = 0, missing = 0;
  for (const item of await Item.find()) {
    const next = normalise(item.image);
    if (next && !/^https?:/i.test(next) && !exists(next)) { missing++; console.warn(`MISSING FILE  ${item.name}  ->  ${item.image}`); }
    if (next !== item.image) {
      fixed++; console.log(`${write ? "FIXED" : "WOULD FIX"}  ${item.image}  ->  ${next}`);
      if (write) { item.image = next; await item.save(); }
    }
  }
  console.log(`Done. ${fixed} path(s) ${write ? "fixed" : "need normalising"}, ${missing} missing file(s).`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
