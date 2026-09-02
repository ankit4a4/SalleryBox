const AppError = require('../utils/AppError');

/**
 * Restricts a route to specific roles. Must run after requireAuth so
 * req.user is populated.
 *
 * Usage: router.get('/admin/thing', requireAuth, requireRole('admin', 'super_admin'), handler)
 */
function requireRole(...allowedRoles) {
  return function roleCheck(req, res, next) {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to access this resource.', 403));
    }
    next();
  };
}

module.exports = { requireRole };
