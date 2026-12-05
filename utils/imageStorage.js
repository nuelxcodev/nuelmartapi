const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");

// sharp is optional: without it uploads are stored as-is instead of optimised WebP.
let sharp = null;
try {
  sharp = require("sharp");
} catch {
  console.warn("[images] 'sharp' is not installed – uploads will be stored without optimisation.");
}

const PUBLIC_PREFIX = "/images/";
// Only files this module created (prefix "p-") may ever be deleted – legacy images can be shared by several products.
const MANAGED = /^p-[a-z0-9-]+\.(webp|jpe?g|png|avif)$/i;
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };

async function saveImage(file) {
  await fs.mkdir(config.uploadDir, { recursive: true });
  const id = `p-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;

  if (!sharp) {
    const name = `${id}.${EXT[file.mimetype] || "jpg"}`;
    await fs.writeFile(path.join(config.uploadDir, name), file.buffer);
    return { image: PUBLIC_PREFIX + name, thumbnail: "" };
  }

  const main = `${id}.webp`;
  const thumb = `${id}-sm.webp`;
  try {
    const base = sharp(file.buffer, { failOn: "error" }).rotate(); // honour EXIF orientation
    await Promise.all([
      base.clone().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(config.uploadDir, main)),
      base.clone().resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(config.uploadDir, thumb)),
    ]);
  } catch (err) {
    throw Object.assign(new Error("One of the files is not a valid image."), { status: 400 });
  }
  return { image: PUBLIC_PREFIX + main, thumbnail: PUBLIC_PREFIX + thumb };
}

async function removeImage(publicPath) {
  if (typeof publicPath !== "string" || !publicPath.startsWith(PUBLIC_PREFIX)) return;
  const name = path.basename(publicPath);
  if (!MANAGED.test(name)) return;
  const thumb = name.replace(/(\.\w+)$/, "-sm$1");
  await Promise.all(
    [name, thumb].map((n) => fs.unlink(path.join(config.uploadDir, n)).catch(() => {}))
  );
}

module.exports = { saveImage, removeImage, PUBLIC_PREFIX };
