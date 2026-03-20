/**
 * tests/setup.js
 *
 * Global test setup for the backend test suite.
 * Sets environment variables before any test module is loaded.
 *
 * Jest picks this up via "setupFilesAfterFramework" in package.json.
 */

// Set test environment variables before config/index.js is loaded
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://postgres:password@localhost:5432/samta_test';
process.env.JWT_SECRET = 'test_jwt_secret_for_unit_tests_only';
process.env.JWT_EXPIRES_IN = '1h';
process.env.SARVAM_TTS_API_KEY = 'test_tts_key';
process.env.SARVAM_STT_API_KEY = 'test_stt_key';
process.env.SARVAM_CHAT_API_KEY = 'test_chat_key';
process.env.PORT = '5001';
