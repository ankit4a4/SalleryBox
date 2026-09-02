const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

/**
 * Runs after an array of express-validator chains. Collects any
 * validation errors and forwards a single AppError(400) with the
 * first message, keeping response shape consistent with the rest of
 * the API (funnels through middleware/errorHandler.js).
 */
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const first = errors.array()[0];
    return next(new AppError(first.msg, 400));
  }
  next();
}

module.exports = validate;
