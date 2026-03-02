/**
 * src/app.js
 *
 * Express application setup.
 * Separated from src/index.js so the app can be imported in tests
 * without starting the HTTP server.
 */

const express = require('express');
const cors = require('cors');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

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
