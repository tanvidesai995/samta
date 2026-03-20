/**
 * src/routes/admin.routes.js
 *
 * Admin-only routes — require both valid JWT (authenticate) and admin role (requireAdmin).
 */

const { Router } = require('express');
const authenticate = require('../middleware/authenticate');
const requireAdmin = require('../middleware/requireAdmin');
const adminController = require('../controllers/admin.controller');

const router = Router();

// All admin routes require authentication + admin role
router.use(authenticate, requireAdmin);

router.get('/sessions', adminController.listSessions);
router.get('/sessions/:id', adminController.getSessionDetail);
router.get('/export', adminController.exportCsv);

module.exports = router;
