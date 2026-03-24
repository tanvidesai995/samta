/**
 * tests/audio-files.test.js
 *
 * Verifies that all pre-recorded TTS audio files exist and are valid WAV files.
 * These files are the replacement for runtime TTS API calls.
 *
 * Checks per file:
 *   1. File exists on disk
 *   2. File size > 44 bytes (WAV header is 44 bytes; any real audio is larger)
 *   3. First 4 bytes = 'RIFF' and bytes 8-11 = 'WAVE' (valid WAV header)
 */

const fs = require('fs');
const path = require('path');

const AUDIO_ROOT = path.resolve(__dirname, '../../frontend/public/audio');

// ─── Expected file manifests ───────────────────────────────────────────────────

const COMMON = ['intro', 'complete', 'scale_reminder', 'retry_1', 'retry_2', 'retry_3'];
const QUESTIONS = Array.from({ length: 10 }, (_, i) => `question_${i + 1}`);
const ACK_EN = Array.from({ length: 6 }, (_, i) => `ack_${i + 1}`); // ack_1 – ack_6
const ACK_HI = Array.from({ length: 5 }, (_, i) => `ack_${i + 1}`); // ack_1 – ack_5

const EN_FILES = [...COMMON, ...QUESTIONS, ...ACK_EN];
const HI_FILES = [...COMMON, ...QUESTIONS, ...ACK_HI];

// ─── WAV header validation ────────────────────────────────────────────────────

function readHeader(filePath) {
  const buf = Buffer.alloc(12);
  const fd = fs.openSync(filePath, 'r');
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  return buf;
}

function validateWav(filePath) {
  expect(fs.existsSync(filePath)).toBe(true);
  expect(fs.statSync(filePath).size).toBeGreaterThan(44);
  const header = readHeader(filePath);
  expect(header.slice(0, 4).toString('ascii')).toBe('RIFF');
  expect(header.slice(8, 12).toString('ascii')).toBe('WAVE');
}

// ─── EN file tests ────────────────────────────────────────────────────────────

describe('Audio files — English (en)', () => {
  test.each(EN_FILES)('%s.wav exists and is a valid WAV', (key) => {
    validateWav(path.join(AUDIO_ROOT, 'en', `${key}.wav`));
  });

  it('has exactly 22 files', () => {
    const files = fs.readdirSync(path.join(AUDIO_ROOT, 'en')).filter((f) => f.endsWith('.wav'));
    expect(files).toHaveLength(22);
  });
});

// ─── HI file tests ────────────────────────────────────────────────────────────

describe('Audio files — Hindi (hi)', () => {
  test.each(HI_FILES)('%s.wav exists and is a valid WAV', (key) => {
    validateWav(path.join(AUDIO_ROOT, 'hi', `${key}.wav`));
  });

  it('has exactly 21 files (no ack_6 — Hindi only has 5 acks)', () => {
    const files = fs.readdirSync(path.join(AUDIO_ROOT, 'hi')).filter((f) => f.endsWith('.wav'));
    expect(files).toHaveLength(21);
  });
});

// ─── ACK count consistency check ─────────────────────────────────────────────

describe('ACK_COUNTS consistency with scoring.service', () => {
  const { getRandomAckKey } = require('../src/services/scoring.service');

  it('getRandomAckKey("en") always returns ack_1 through ack_6', () => {
    const keys = new Set(Array.from({ length: 100 }, () => getRandomAckKey('en')));
    keys.forEach((k) => expect(k).toMatch(/^ack_[1-6]$/));
    // All 6 EN files must exist (already checked above, but verify no ack_7)
    expect(fs.existsSync(path.join(AUDIO_ROOT, 'en', 'ack_7.wav'))).toBe(false);
  });

  it('getRandomAckKey("hi") always returns ack_1 through ack_5', () => {
    const keys = new Set(Array.from({ length: 100 }, () => getRandomAckKey('hi')));
    keys.forEach((k) => expect(k).toMatch(/^ack_[1-5]$/));
    // ack_6 must NOT exist for Hindi
    expect(fs.existsSync(path.join(AUDIO_ROOT, 'hi', 'ack_6.wav'))).toBe(false);
  });

  it('getRandomRetryKey always returns retry_1 through retry_3', () => {
    const { getRandomRetryKey } = require('../src/services/scoring.service');
    const keys = new Set(Array.from({ length: 100 }, () => getRandomRetryKey()));
    keys.forEach((k) => expect(k).toMatch(/^retry_[1-3]$/));
  });
});
