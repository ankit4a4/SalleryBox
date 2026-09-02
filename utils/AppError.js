/**
 * Lightweight error class carrying an HTTP statusCode, so any
 * controller/service can `throw new AppError('message', 400)` and have
 * it funnel correctly through middleware/errorHandler.js via next(error).
 */
class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    // Marks this as a "known/trusted" error whose message is safe to
    // send to the client. Unexpected errors (programming bugs, driver
    // errors, etc.) are NOT AppErrors and must never leak err.message
    // to the client in production (see middleware/errorHandler.js).
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
