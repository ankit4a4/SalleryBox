const fs = require('fs');

/**
 * Centralized error-handling middleware.
 * Any controller that calls next(error) ends up here.
 */
function errorHandler(err, req, res, next) {
  console.error('[Error]', err.stack || err.message || err);

  // Best-effort cleanup: if a file was uploaded (e.g. an attendance
  // selfie via multer) but the request failed downstream (validation,
  // geofence, etc.), don't leave an orphaned file on disk.
  if (req.file && req.file.path) {
    fs.unlink(req.file.path, () => {});
  }

  const statusCode = err.statusCode && Number.isInteger(err.statusCode)
    ? err.statusCode
    : 500;

  // Only "operational" errors (thrown deliberately via AppError, e.g.
  // validation/authorization/business-rule failures) have a message
  // that's safe to show a client. Anything else (unexpected driver
  // errors, programming bugs) could contain internal implementation
  // details, so in production it's replaced with a generic message —
  // the real error is still logged server-side above.
  const isProduction = process.env.NODE_ENV === 'production';
  const safeMessage =
    err.isOperational || !isProduction
      ? err.message || 'Internal Server Error'
      : 'Something went wrong. Please try again later.';

  res.status(statusCode).json({
    success: false,
    message: safeMessage,
  });
}

/**
 * Handles requests to undefined routes (404).
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

module.exports = { errorHandler, notFoundHandler };
