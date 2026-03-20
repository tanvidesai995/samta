/**
 * src/app.js
 *
 * Express application setup.
 * Separated from src/index.js so the app can be imported in tests
 * without starting the HTTP server.
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// ─── Security ─────────────────────────────────────────────────────────────────
// Helmet sets sensible HTTP security headers
app.use(helmet());

// Rate limiting — 100 req/15min per IP on all /api routes
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

// Stricter limit on auth routes — 10 req/15min (brute-force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

if (process.env.NODE_ENV !== 'test') {
  app.use('/api', generalLimiter);
  app.use('/api/auth', authLimiter);
}

// ─── CORS ────────────────────────────────────────────────────────────────────
// Allow requests from the React frontend in development.
// In production (Milestone 3), replace with explicit origin allowlist.
app.use(
  cors({
    origin:
      process.env.NODE_ENV === 'production'
        ? process.env.ALLOWED_ORIGIN || 'https://samta.yourdomain.com'
        : ['http://localhost:5173', 'http://localhost:3000'],
    credentials: true,
  })
);

// ─── Body parsing ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api', routes);

// ─── 404 handler ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Cannot ${req.method} ${req.path}`,
  });
});

// ─── Global error handler ─────────────────────────────────────────────────────
// MUST be registered after all routes
app.use(errorHandler);

module.exports = app;
