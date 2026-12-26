const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

const UPLOAD_DIRS = {
  vehicles: path.resolve(__dirname, '..', 'uploads', 'vehicles'),
  licences: path.resolve(__dirname, '..', 'uploads', 'licences'),
  damages: path.resolve(__dirname, '..', 'uploads', 'damages')
};

for (const dir of Object.values(UPLOAD_DIRS)) {
  fs.mkdirSync(dir, { recursive: true });
}

// Safely delete a file only if it stays inside baseDir
function safeUnlink(baseDir, filePath) {
  if (!filePath) return;
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(baseDir + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  } catch {
    // Ignore if already deleted
  }
}

// Check real file signature (magic bytes) using Node fs + Buffer
function hasValidMagicBytes(filePath, ext) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(4);
    const bytesRead = fs.readSync(fd, buf, 0, 4, 0);
    if (ext === '.pdf') {
      return bytesRead >= 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46; // %PDF
    }
    if (ext === '.jpg' || ext === '.jpeg') {
      return bytesRead >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff; // JPEG
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

// Reusable upload builder: storage + type check + magic-byte check
function makeUpload({ dir, field, maxFiles = 1, allowedExts, allowedMimes, typeError, contentError }) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = allowedExts.includes(ext) ? (ext === '.jpeg' ? '.jpg' : ext) : '';
      cb(null, `${crypto.randomBytes(16).toString('hex')}${safeExt}`);
    }
  });

  const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (!allowedExts.includes(ext) || !allowedMimes.includes(mime)) {
      const err = new Error(typeError);
      err.statusCode = 400;
      return cb(err, false);
    }
    cb(null, true);
  };

  const parser = multer({
    storage,
    fileFilter,
    limits: { fileSize: MAX_FILE_SIZE, files: maxFiles }
  });

  const verifyContent = (req, res, next) => {
    const files = req.file ? [req.file] : (Array.isArray(req.files) ? req.files : []);
    for (const file of files) {
      const resolved = path.resolve(file.path);
      const ext = path.extname(file.originalname || '').toLowerCase();
      const insideDir = resolved.startsWith(dir + path.sep);
      let valid = false;
      try {
        valid = insideDir && hasValidMagicBytes(resolved, ext);
      } catch {
        valid = false;
      }
      if (!valid) {
        for (const f of files) safeUnlink(dir, f.path);
        return res.status(400).json({ message: contentError });
      }
    }
    next();
  };

  return [maxFiles === 1 ? parser.single(field) : parser.array(field, maxFiles), verifyContent];
}

module.exports = {
  UPLOAD_DIRS,
  MAX_FILE_SIZE,
  safeUnlink,
  uploadLicence: makeUpload({
    dir: UPLOAD_DIRS.licences,
    field: 'licence',
    maxFiles: 1,
    allowedExts: ['.pdf', '.jpg', '.jpeg'],
    allowedMimes: ['application/pdf', 'image/jpeg'],
    typeError: 'Only PDF or JPG/JPEG files are allowed for driving licences (max 2 MB).',
    contentError: 'Invalid licence file content. Upload a genuine PDF or JPG/JPEG file (max 2 MB).'
  }),
  uploadVehicleImage: makeUpload({
    dir: UPLOAD_DIRS.vehicles,
    field: 'image',
    maxFiles: 1,
    allowedExts: ['.jpg', '.jpeg'],
    allowedMimes: ['image/jpeg'],
    typeError: 'Only JPG/JPEG images are allowed for vehicles (max 2 MB).',
    contentError: 'Invalid image file content. Upload a genuine JPG/JPEG image (max 2 MB).'
  }),
  uploadDamagePhotos: makeUpload({
    dir: UPLOAD_DIRS.damages,
    field: 'photos',
    maxFiles: 5,
    allowedExts: ['.jpg', '.jpeg'],
    allowedMimes: ['image/jpeg'],
    typeError: 'Only JPG/JPEG images are allowed for damage photos (max 2 MB each, up to 5 files).',
    contentError: 'Invalid damage photo content. All photos must be genuine JPG/JPEG images (max 2 MB each).'
  })
};
