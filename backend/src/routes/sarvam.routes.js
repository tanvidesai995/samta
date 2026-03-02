/**
 * src/routes/sarvam.routes.js
 *
 * Sarvam AI service routes (protected — require JWT):
 *   POST /api/sarvam/tts  — text to speech
 *   POST /api/sarvam/stt  — speech to text (file upload)
 *
 * All routes require authenticate middleware.
 * Audio upload is handled by multer (in-memory storage, 10MB limit).
 */

const { Router } = require('express');
const multer = require('multer');
const authenticate = require('../middleware/authenticate');
const sarvamController = require('../controllers/sarvam.controller');

const router = Router();

// multer: store uploaded audio in memory as Buffer
// Only accept audio/wav and audio/wave MIME types
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max audio file
  },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = ['audio/wav', 'audio/wave', 'audio/x-wav'];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `Invalid audio format: ${file.mimetype}. Only WAV audio is supported.`
        )
      );
    }
  },
});

// Apply JWT auth to all sarvam routes
router.use(authenticate);

/**
 * POST /api/sarvam/tts
 * Body: { text: string, language: 'en' | 'hi' }
 * Response: audio/wav buffer
 */
router.post('/tts', sarvamController.tts);

/**
 * POST /api/sarvam/stt
 * Multipart: audio (WAV file), language ('en' | 'hi')
 * Response: { success, transcript, confidence }
 */
router.post('/stt', upload.single('audio'), sarvamController.stt);

module.exports = router;
