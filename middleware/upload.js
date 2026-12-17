const fs = require('fs');
const path = require('path');
const multer = require('multer');

const previewDir = path.resolve('public/uploads/previews');
const protectedFilesDir = path.resolve('storage/files');
fs.mkdirSync(previewDir, { recursive: true });
fs.mkdirSync(protectedFilesDir, { recursive: true });

function safeName(original) {
  const ext = path.extname(original).toLowerCase();
  const base = path.basename(original, ext).replace(/[^a-z0-9_-]+/gi, '_').slice(0, 60);
  return `${Date.now()}_${base}${ext}`;
}

const previewUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, previewDir),
    filename: (_req, file, cb) => cb(null, safeName(file.originalname))
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) return cb(null, true);
    return cb(new Error('Preview must be an image or video file'));
  }
});

const digitalFileUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, protectedFilesDir),
    filename: (_req, file, cb) => cb(null, safeName(file.originalname))
  }),
  limits: { fileSize: 250 * 1024 * 1024 }
});

module.exports = { previewUpload, digitalFileUpload, protectedFilesDir };
