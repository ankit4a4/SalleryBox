/**
 * Wraps an async controller/middleware fn so any thrown error or
 * rejected promise is forwarded to next(error), keeping the
 * async/await + try/catch style used by the existing codebase without
 * repeating the boilerplate in every function.
 */
function catchAsync(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = catchAsync;
