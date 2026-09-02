const multer = require('multer');
const AppError = require('../utils/AppError');

// Selfies are no longer written to local disk (that storage was
// ephemeral on redeploy/restart, which was why images kept
// disappearing). memoryStorage keeps the file as a buffer on
// req.file.buffer, which attendanceService.js uploads straight to
// Cloudinary — see utils/cloudinaryUpload.js.
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SELFIE_BYTES = 5 * 1024 * 1024; // 5MB

const storage = multer.memoryStorage();

function fileFilter(req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(new AppError('Selfie must be a JPEG, PNG, or WebP image.', 400));
  }
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_SELFIE_BYTES, files: 1 },
});

// Wraps multer's single-file middleware so upload errors (bad type,
// too large) come back as the app's standard JSON error shape instead
// of multer's default error format.
function selfieUploadMiddleware(fieldName) {
  const single = upload.single(fieldName);
  return function handleSelfieUpload(req, res, next) {
    single(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError('Selfie image is too large (max 5MB).', 400));
        }
        return next(new AppError('Selfie upload failed.', 400));
      }
      if (err) return next(err);
      next();
    });
  };
}

module.exports = { selfieUploadMiddleware, ALLOWED_MIME_TYPES };
