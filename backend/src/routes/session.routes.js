/**
 * src/routes/session.routes.js
 *
 * Session lifecycle routes — all protected by JWT authentication.
 * Audio upload handled by multer with strict WAV-only filter (10MB max).
 */

const { Router } = require('express');
const multer = require('multer');
const authenticate = require('../middleware/authenticate');
const sessionController = require('../controllers/session.controller');

const router = Router();

// All session routes require authentication
router.use(authenticate);

// Multer configuration — in-memory storage, WAV files only, 10MB limit
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['audio/wav', 'audio/wave', 'audio/x-wav'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('WAV only'));
    }
  },
});

// ─── Routes ───────────────────────────────────────────────────────────────────

// Create a new session
router.post('/', sessionController.createSession);

// Submit one audio turn and receive next prompt
router.post('/:id/turn', upload.single('audio'), sessionController.submitTurn);

// Get current session state (for resume on refresh)
router.get('/:id', sessionController.getSession);

// Abandon an in-progress session
router.patch('/:id/abandon', sessionController.abandonSession);

module.exports = router;
