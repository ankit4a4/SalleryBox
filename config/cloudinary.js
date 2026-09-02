const cloudinary = require('cloudinary').v2;

/**
 * Configures the Cloudinary SDK from environment variables. Used to
 * store attendance selfies off the app server's (ephemeral) local
 * disk, so images survive restarts/redeploys — see
 * utils/cloudinaryUpload.js for the actual upload/delete calls.
 */
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

module.exports = cloudinary;
