/**
 * src/middleware/requireAdmin.js
 *
 * Guards admin-only routes. Must be applied after the authenticate middleware.
 * Returns 403 if the authenticated user does not have the 'admin' role.
 */

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin access required' });
  }
  next();
}

module.exports = requireAdmin;
