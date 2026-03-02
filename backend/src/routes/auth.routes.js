/**
 * src/routes/auth.routes.js
 *
 * Authentication routes:
 *   POST /api/auth/register  — create account, receive UID + JWT
 *   POST /api/auth/login     — authenticate with UID + password, receive JWT
 *   GET  /api/auth/me        — get current user profile (protected)
 */

const { Router } = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/auth.controller');
const authenticate = require('../middleware/authenticate');

const router = Router();

// ─── Validation rules ─────────────────────────────────────────────────────────

const registerValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),

  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters')
    .isLength({ max: 128 })
    .withMessage('Password must not exceed 128 characters'),
];

const loginValidation = [
  body('uid')
    .trim()
    .notEmpty()
    .withMessage('UID is required')
    .matches(/^SAMTA-[A-Z0-9]{4}$/i)
    .withMessage('UID must be in the format SAMTA-XXXX'),

  body('password')
    .notEmpty()
    .withMessage('Password is required'),
];

// ─── Routes ───────────────────────────────────────────────────────────────────

/**
 * POST /api/auth/register
 * Creates a new participant account.
 * Returns the generated UID — the user must save this to log in later.
 */
router.post('/register', registerValidation, authController.register);

/**
 * POST /api/auth/login
 * Authenticates with UID + password. Returns JWT.
 */
router.post('/login', loginValidation, authController.login);

/**
 * GET /api/auth/me
 * Returns the authenticated user's profile.
 * Requires valid Bearer JWT.
 */
router.get('/me', authenticate, authController.me);

module.exports = router;
