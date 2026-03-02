/**
 * src/middleware/errorHandler.js
 *
 * Centralised Express error-handling middleware.
 * Catches all errors passed via next(error) and returns a structured JSON response.
 *
 * Must be registered LAST in the middleware chain (after all routes).
 */

const config = require('../config');

/**
 * @param {Error} err
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function errorHandler(err, req, res, next) {
  // Log full error details server-side
  console.error(`[Error] ${err.message}`, {
    stack: config.nodeEnv === 'development' ? err.stack : undefined,
    path: req.path,
    method: req.method,
  });

  // Map known error codes to HTTP status codes
  const statusMap = {
    INVALID_CREDENTIALS: 401,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    VALIDATION_ERROR: 422,
    CONFLICT: 409,
  };

  const status = err.statusCode || statusMap[err.code] || 500;

  // Avoid leaking internal error details in production
  const message =
    status < 500
      ? err.message
      : config.nodeEnv === 'development'
      ? err.message
      : 'An unexpected error occurred.';

  res.status(status).json({
    success: false,
    message,
    // Only include error code in non-500 responses
    ...(err.code && status < 500 && { code: err.code }),
  });
}

module.exports = errorHandler;
