/**
 * src/controllers/auth.controller.js
 *
 * Handles HTTP request/response for authentication endpoints.
 * Input validation is done here; business logic is delegated to auth.service.js.
 */

const { validationResult } = require('express-validator');
const authService = require('../services/auth.service');

/**
 * POST /api/auth/register
 *
 * Request body:
 *   { name: string, password: string }
 *
 * Response 201:
 *   { success: true, uid: string, name: string, token: string }
 */
async function register(req, res, next) {
  try {
    // Check express-validator results
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array(),
      });
    }

    const { name, password } = req.body;
    const { user, token } = await authService.register({ name, password });

    return res.status(201).json({
      success: true,
      message: `Registration successful. Your login ID is ${user.uid} — save this, you will need it to log in.`,
      user,
      uid: user.uid,
      name: user.name,
      token,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/login
 *
 * Request body:
 *   { uid: string, password: string }
 *
 * Response 200:
 *   { success: true, uid: string, name: string, token: string }
 */
async function login(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array(),
      });
    }

    const { uid, password } = req.body;
    const { user, token } = await authService.login({ uid, password });

    return res.status(200).json({
      success: true,
      user,
      uid: user.uid,
      name: user.name,
      token,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/auth/me
 *
 * Protected route — returns the currently authenticated user's profile.
 * Requires authenticate middleware.
 */
async function me(req, res) {
  return res.status(200).json({
    success: true,
    user: req.user, // Populated by authenticate middleware
  });
}

module.exports = { register, login, me };
