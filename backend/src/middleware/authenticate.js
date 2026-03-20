/**
 * src/middleware/authenticate.js
 *
 * JWT authentication middleware for protected routes.
 *
 * Validates the Bearer token from the Authorization header,
 * decodes the payload, and attaches the user object to req.user.
 *
 * Usage:
 *   router.get('/protected', authenticate, (req, res) => {
 *     res.json({ user: req.user });
 *   });
 */

const jwt = require('jsonwebtoken');
const config = require('../config');

/**
 * Express middleware that verifies JWT and populates req.user.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  // Expect "Authorization: Bearer <token>"
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Provide a Bearer token.',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, config.jwt.secret);

    // Attach decoded payload to request for downstream handlers
    req.user = {
      id: decoded.sub,
      uid: decoded.uid,
      name: decoded.name,
      role: decoded.role,
    };

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token has expired. Please log in again.',
      });
    }

    return res.status(401).json({
      success: false,
      message: 'Invalid token.',
    });
  }
}

module.exports = authenticate;
