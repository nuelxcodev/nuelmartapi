const multer = require("multer");

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

const upload = multer({
  storage: multer.memoryStorage(), // processed by sharp, then written once – no temp files to clean up
  limits: { fileSize: 6 * 1024 * 1024, files: 8, fields: 60 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) return cb(null, true);
    cb(Object.assign(new Error("Only JPEG, PNG, WebP or AVIF images are allowed."), { status: 400 }));
  },
});

module.exports = { uploadProductImages: upload.array("images", 8) };
