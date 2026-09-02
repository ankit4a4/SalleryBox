const cloudinary = require('../config/cloudinary');
const AppError = require('./AppError');

/**
 * Uploads an in-memory selfie buffer (from multer's memoryStorage) to
 * Cloudinary and returns the public URL + public_id (public_id is kept
 * so the image can be deleted later, e.g. on a failed DB save).
 *
 * Buffer -> base64 data URI is fine here since selfies are capped at
 * 5MB by selfieUpload middleware.
 */
async function uploadSelfie(buffer, mimetype, folder = 'attendance-selfies') {
  const dataUri = `data:${mimetype};base64,${buffer.toString('base64')}`;

  try {
    const result = await cloudinary.uploader.upload(dataUri, {
      folder,
      resource_type: 'image',
    });
    return { url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    throw new AppError('Selfie upload failed. Please try again.', 502);
  }
}

// Best-effort cleanup — never throws, mirrors old safeUnlink behavior.
function deleteSelfie(publicId) {
  if (!publicId) return;
  cloudinary.uploader.destroy(publicId).catch(() => {});
}

module.exports = { uploadSelfie, deleteSelfie };
