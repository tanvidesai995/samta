/**
 * src/routes/index.js
 *
 * Aggregates all route modules and mounts them under /api.
 * Adding new route modules: import here and add to the router.
 */

const { Router } = require('express');
const authRoutes = require('./auth.routes');
const sarvamRoutes = require('./sarvam.routes');

const router = Router();

// Health check — no auth required
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'samta-backend',
  });
});

// Feature routes
router.use('/auth', authRoutes);
router.use('/sarvam', sarvamRoutes);

// Session routes (Milestone 2)
const sessionRoutes = require('./session.routes');
router.use('/sessions', sessionRoutes);

// Admin routes (Milestone 2)
const adminRoutes = require('./admin.routes');
router.use('/admin', adminRoutes);

module.exports = router;
