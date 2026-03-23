/**
 * src/config/index.js
 *
 * Centralises all environment variable access and validates required vars
 * on startup. Fail fast: if a required variable is missing, the process exits
 * with a clear error rather than silently failing later.
 */

require('dotenv').config();

const REQUIRED_VARS = [
  'DATABASE_URL',
  'JWT_SECRET',
  'SARVAM_TTS_API_KEY',
  'SARVAM_STT_API_KEY',
  'SARVAM_CHAT_API_KEY',
];

// Validate on load — only in non-test environments to allow mocked .env in tests
if (process.env.NODE_ENV !== 'test') {
  const missing = REQUIRED_VARS.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(
      `❌ Missing required environment variables: ${missing.join(', ')}\n` +
        `   Copy backend/.env.example to backend/.env and fill in your values.`
    );
    process.exit(1);
  }
}

const config = {
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',

  database: {
    url: process.env.DATABASE_URL,
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'test_secret_do_not_use_in_production',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  sarvam: {
    // TTS and STT use separate API keys as per Sarvam's subscription model
    ttsApiKey: process.env.SARVAM_TTS_API_KEY,
    sttApiKey: process.env.SARVAM_STT_API_KEY,

    // WebSocket endpoints — Sarvam Streaming API
    ttsWsUrl: 'wss://api.sarvam.ai/v1/text-to-speech-streaming',
    sttWsUrl: 'wss://api.sarvam.ai/v1/speech-to-text-streaming',

    // TTS configuration
    tts: {
      model: 'bulbul:v3',
      speakers: {
        en: 'shubh',  // English (Indian accent) voice
        hi: 'manisha',  // Hindi voice
      },
      outputAudioCodec: 'wav',
      outputAudioBitrate: '128k',
      pace: 1.0,
    },

    // STT configuration
    stt: {
      model: 'saaras:v3',
      mode: 'transcribe',
      languageCodes: {
        en: 'en-IN',
        hi: 'hi-IN',
      },
      sampleRate: 16000,         // 16kHz recommended by Sarvam
      inputAudioCodec: 'wav',
      highVadSensitivity: true,
      vadSignals: true,
    },

    // Chat (Sarvam-M) configuration — for Tier 3 clarification
    chat: {
      chatApiKey: process.env.SARVAM_CHAT_API_KEY,
      chatRestUrl: 'https://api.sarvam.ai/v1/chat/completions',
      chatModel: 'sarvam-m',
    },
  },
};

module.exports = config;
