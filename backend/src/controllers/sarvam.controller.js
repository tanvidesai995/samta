/**
 * src/controllers/sarvam.controller.js
 *
 * HTTP handlers for Sarvam AI service endpoints.
 * Milestone 1: exposes TTS and STT as REST endpoints for frontend consumption.
 *
 * Note: In Milestone 2, TTS may be upgraded to stream audio directly via WebSocket
 * to the frontend to reduce latency. These REST wrappers remain useful for testing.
 */

const sarvamService = require('../services/sarvam.service');
const { assertWavBuffer } = require('../utils/audioValidation');

/**
 * POST /api/sarvam/tts
 *
 * Converts text to speech via Sarvam TTS API.
 *
 * Request body:
 *   { text: string, language: 'en' | 'hi' }
 *
 * Response 200:
 *   Audio buffer streamed as audio/wav
 *
 * Protected: requires authenticate middleware
 */
async function tts(req, res, next) {
  try {
    const { text, language = 'en' } = req.body;

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return res.status(422).json({
        success: false,
        message: 'text is required and must be a non-empty string',
      });
    }

    if (!['en', 'hi'].includes(language)) {
      return res.status(422).json({
        success: false,
        message: "language must be 'en' or 'hi'",
      });
    }

    const audioBuffer = await sarvamService.textToSpeech(text.trim(), language);

    // Stream audio back as WAV
    res.set({
      'Content-Type': 'audio/wav',
      'Content-Length': audioBuffer.length,
      'Cache-Control': 'no-cache',
    });

    return res.send(audioBuffer);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/sarvam/stt
 *
 * Transcribes speech audio via Sarvam STT API.
 *
 * Request: multipart/form-data
 *   - audio: WAV file (16kHz recommended)
 *   - language: 'en' | 'hi'
 *
 * Response 200:
 *   { success: true, transcript: string, confidence: number|null }
 *
 * Protected: requires authenticate middleware
 *
 * Note: File upload middleware (multer) is configured in routes.
 */
async function stt(req, res, next) {
  try {
    if (!req.file) {
      return res.status(422).json({
        success: false,
        message: 'audio file is required (multipart/form-data field: audio)',
      });
    }

    const language = req.body.language || 'en';

    if (!['en', 'hi'].includes(language)) {
      return res.status(422).json({
        success: false,
        message: "language must be 'en' or 'hi'",
      });
    }

    assertWavBuffer(req.file.buffer);

    // req.file.buffer contains the uploaded WAV audio
    assertWavBuffer(req.file.buffer);
    const result = await sarvamService.speechToText(req.file.buffer, language);

    return res.status(200).json({
      success: true,
      transcript: result.transcript,
      confidence: result.confidence,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { tts, stt };
