/**
 * src/services/sarvam.service.js
 *
 * Service layer for Sarvam AI API integrations.
 *
 * This file provides wrapper functions for:
 *   - Text-to-Speech (TTS): bulbul:v3 — streaming WebSocket
 *   - Speech-to-Text (STT): saaras:v3 — streaming WebSocket
 *
 * Both APIs use WebSocket-based streaming as per Sarvam API docs:
 *   TTS: https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/text-to-speech/streaming-api
 *   STT: https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/speech-to-text/streaming-api
 *
 * Milestone 1 scope:
 *   - Wrappers are fully wired to real Sarvam endpoints
 *   - TTS returns audio buffer (base64 chunks assembled)
 *   - STT accepts a WAV buffer and returns transcript string
 *   - Full streaming integration (chunked playback, VAD loop) is Milestone 2
 *
 * Audio format notes:
 *   - STT accepts WAV or raw PCM only (NOT webm/mp3/ogg)
 *   - Frontend records at 16kHz WAV via MediaRecorder (see useMediaRecorder hook)
 *   - TTS outputs WAV audio chunks
 */

const WebSocket = require('ws');
const config = require('../config');

const TTS_MAX_CHARS = 500;

/**
 * Normalizes text for TTS and enforces Sarvam's per-input length limit.
 */
function prepareTtsInput(text) {
  const normalized = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) {
    throw new Error('TTS input text is empty');
  }

  if (normalized.length <= TTS_MAX_CHARS) {
    return normalized;
  }

  const clipped = normalized.slice(0, TTS_MAX_CHARS);
  const lastSpace = clipped.lastIndexOf(' ');

  // Prefer clipping at a word boundary when possible.
  return lastSpace >= 350 ? clipped.slice(0, lastSpace).trim() : clipped;
}

// ─── TTS ─────────────────────────────────────────────────────────────────────

/**
 * Converts text to speech using Sarvam's REST API.
 * Returns a Buffer of the generated audio (WAV format).
 */
async function textToSpeech(text, language = 'en') {
  const { ttsApiKey } = config.sarvam;
  const targetLanguageCode = language === 'hi' ? 'hi-IN' : 'en-IN';
  const safeText = prepareTtsInput(text);

  const response = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': ttsApiKey,
    },
    body: JSON.stringify({
      inputs: [safeText],
      target_language_code: targetLanguageCode,
      speaker: config.sarvam.tts.speakers[language] || config.sarvam.tts.speakers.en,
      model: config.sarvam.tts.model,
      pace: config.sarvam.tts.pace,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(`TTS API error: ${data.error?.message || response.statusText}`);
  }
  
  if (!data.audios || data.audios.length === 0) {
    throw new Error('TTS: No audio data received from Sarvam API');
  }

  // The REST API returns an array of base64-encoded strings
  return Buffer.from(data.audios[0], 'base64');
}

// ─── STT ─────────────────────────────────────────────────────────────────────

/**
 * Transcribes speech audio using Sarvam's REST API.
 *
 * @param {Buffer} audioBuffer - WAV audio buffer (16kHz, mono recommended)
 * @param {string} language - 'en' or 'hi'
 */
async function speechToText(audioBuffer, language = 'en') {
  const { sttApiKey, stt } = config.sarvam;
  const languageCode = stt.languageCodes[language] || stt.languageCodes.en;

  const formData = new FormData();
  // Provide the file buffer with a filename
  formData.append('file', new Blob([audioBuffer], { type: 'audio/wav' }), 'audio.wav');
  formData.append('model', 'saaras:v3');
  formData.append('language_code', languageCode);

  const response = await fetch('https://api.sarvam.ai/speech-to-text', {
    method: 'POST',
    headers: {
      'api-subscription-key': sttApiKey,
    },
    body: formData,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(`STT API error: ${data.error?.message || response.statusText}`);
  }

  // Sarvam STT REST API returns transcription in data.transcript or data.results
  return {
    transcript: data.transcript || (data.results && data.results[0]?.transcript) || '',
    confidence: null,
  };
}

// ─── Language code helper ─────────────────────────────────────────────────────

/**
 * Returns the BCP-47 language code for a given app language key.
 * Extendable for future language additions (Milestone 2+).
 *
 * @param {string} language - App language key ('en' | 'hi')
 * @returns {string} BCP-47 code e.g. 'en-IN', 'hi-IN'
 */
function getLanguageCode(language) {
  const codes = {
    en: 'en-IN',
    hi: 'hi-IN',
    // Future: 'bn': 'bn-IN', 'ta': 'ta-IN', etc.
  };
  return codes[language] || 'en-IN';
}

module.exports = {
  textToSpeech,
  speechToText,
  getLanguageCode,
};
