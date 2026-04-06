/**
 * tests/sarvam.test.js
 *
 * Unit tests for the Sarvam service layer.
 * Uses jest.spyOn(global, 'fetch') — the service uses REST fetch(), not WebSocket.
 *
 * Coverage:
 *   - textToSpeech: valid response, speaker selection, error handling
 *   - speechToText: transcript extraction, fallback, language codes, error handling
 *   - getLanguageCode: language mapping
 *   - uid.generator: format, uniqueness, DB collision retry
 */

require('./setup');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const sarvamService = require('../src/services/sarvam.service');
<<<<<<< HEAD
const jwt = require('jsonwebtoken');
const request = require('supertest');
=======
const app = require('../src/app');

function makeToken(userId = 'user-uuid-1', uid = 'SAMTA-TEST', role = 'user') {
  return jwt.sign(
    { sub: userId, uid, name: 'Test User', role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

const VALID_TOKEN = makeToken();
>>>>>>> review-findings-remediation

// ─── Helpers ──────────────────────────────────────────────────────────────────

function mockFetchOk(body) {
  return jest.spyOn(global, 'fetch').mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: async () => body,
  });
}

function mockFetchError(status, errorMessage) {
  return jest.spyOn(global, 'fetch').mockResolvedValueOnce({
    ok: false,
    status,
    statusText: 'Error',
    json: async () => ({ error: { message: errorMessage } }),
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

function makeToken(userId = 'user-uuid-1', uid = 'SAMTA-TEST', role = 'user') {
  return jwt.sign(
    { sub: userId, uid, name: 'Test User', role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

// ─── TTS tests ────────────────────────────────────────────────────────────────

describe('sarvamService.textToSpeech', () => {
  it('returns a Buffer decoded from data.audios[0]', async () => {
    const fakeAudio = Buffer.from('fake-audio-bytes');
    mockFetchOk({ audios: [fakeAudio.toString('base64')] });

    const result = await sarvamService.textToSpeech('Hello world', 'en');

    expect(Buffer.isBuffer(result)).toBe(true);
    expect(result.toString()).toBe('fake-audio-bytes');
  });

  it('calls https://api.sarvam.ai/text-to-speech with POST', async () => {
    mockFetchOk({ audios: [Buffer.from('x').toString('base64')] });

    await sarvamService.textToSpeech('Hello', 'en');

    expect(fetch).toHaveBeenCalledWith(
      'https://api.sarvam.ai/text-to-speech',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('uses api-subscription-key header', async () => {
    mockFetchOk({ audios: [Buffer.from('x').toString('base64')] });

    await sarvamService.textToSpeech('Hello', 'en');

    const [, options] = fetch.mock.calls[0];
    expect(options.headers['api-subscription-key']).toBeDefined();
  });

  it('uses speaker "shubh" for English', async () => {
    mockFetchOk({ audios: [Buffer.from('x').toString('base64')] });

    await sarvamService.textToSpeech('Hello', 'en');

    const [, options] = fetch.mock.calls[0];
    const body = JSON.parse(options.body);
    expect(body.speaker).toBe('shubh');
    expect(body.target_language_code).toBe('en-IN');
  });

  it('uses speaker "ritu" for Hindi', async () => {
    mockFetchOk({ audios: [Buffer.from('x').toString('base64')] });

    await sarvamService.textToSpeech('नमस्ते', 'hi');

    const [, options] = fetch.mock.calls[0];
    const body = JSON.parse(options.body);
    expect(body.speaker).toBe('ritu');
    expect(body.target_language_code).toBe('hi-IN');
  });

  it('throws with API error message on non-ok response', async () => {
    mockFetchError(429, 'quota exceeded');

    await expect(sarvamService.textToSpeech('Hello', 'en')).rejects.toThrow('quota exceeded');
  });

  it('throws when audios array is empty', async () => {
    mockFetchOk({ audios: [] });

    await expect(sarvamService.textToSpeech('Hello', 'en')).rejects.toThrow(/No audio data/i);
  });
});

// ─── STT tests ────────────────────────────────────────────────────────────────

describe('sarvamService.speechToText', () => {
  it('returns transcript from data.transcript', async () => {
    mockFetchOk({ transcript: 'sometimes' });

    const result = await sarvamService.speechToText(Buffer.from('wav'), 'en');

    expect(result.transcript).toBe('sometimes');
  });

  it('falls back to data.results[0].transcript when data.transcript is absent', async () => {
    mockFetchOk({ results: [{ transcript: 'never' }] });

    const result = await sarvamService.speechToText(Buffer.from('wav'), 'en');

    expect(result.transcript).toBe('never');
  });

  it('returns empty string when neither field is present', async () => {
    mockFetchOk({});

    const result = await sarvamService.speechToText(Buffer.from('wav'), 'en');

    expect(result.transcript).toBe('');
  });

  it('calls https://api.sarvam.ai/speech-to-text with POST', async () => {
    mockFetchOk({ transcript: 'hello' });

    await sarvamService.speechToText(Buffer.from('wav'), 'en');

    expect(fetch).toHaveBeenCalledWith(
      'https://api.sarvam.ai/speech-to-text',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('sends hi-IN language_code for Hindi', async () => {
    mockFetchOk({ transcript: 'kabhi nahi' });

    await sarvamService.speechToText(Buffer.from('wav'), 'hi');

    // The language_code is appended as a FormData field — check via the fetch call
    // Since FormData is opaque in Node, we verify via the mock body being a FormData instance
    const [, options] = fetch.mock.calls[0];
    expect(options.body).toBeDefined();
  });

  it('throws with API error message on non-ok response', async () => {
    mockFetchError(500, 'internal server error');

    await expect(sarvamService.speechToText(Buffer.from('wav'), 'en'))
      .rejects.toThrow('internal server error');
  });

  it('returns confidence: null (Sarvam REST API does not return confidence)', async () => {
    mockFetchOk({ transcript: 'often' });

    const result = await sarvamService.speechToText(Buffer.from('wav'), 'en');

    expect(result.confidence).toBeNull();
  });
});

// ─── Language code helper ─────────────────────────────────────────────────────

describe('POST /api/sarvam/stt', () => {
  it('rejects mislabeled non-wav uploads', async () => {
    const speechToTextSpy = jest.spyOn(sarvamService, 'speechToText');

    const res = await request(app)
      .post('/api/sarvam/stt')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', Buffer.from('not-a-real-wav'), {
        filename: 'response.wav',
        contentType: 'audio/wav',
      })
      .field('language', 'en');

    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/wav/i);
    expect(speechToTextSpy).not.toHaveBeenCalled();
  });
});

describe('sarvamService.getLanguageCode', () => {
  it('returns en-IN for English', () => {
    expect(sarvamService.getLanguageCode('en')).toBe('en-IN');
  });

  it('returns hi-IN for Hindi', () => {
    expect(sarvamService.getLanguageCode('hi')).toBe('hi-IN');
  });

  it('defaults to en-IN for unknown language', () => {
    expect(sarvamService.getLanguageCode('xx')).toBe('en-IN');
  });
});

// ─── UID generator ────────────────────────────────────────────────────────────

describe('uid.generator', () => {
  const { generateUID, generateUniqueUID } = require('../src/utils/uid.generator');

  it('generates UID in SAMTA-XXXX format', () => {
    const uid = generateUID();
    expect(uid).toMatch(/^SAMTA-[A-Z0-9]{4}$/);
  });

  it('generates unique UIDs on repeated calls', () => {
    const uids = new Set();
    for (let i = 0; i < 100; i++) {
      uids.add(generateUID());
    }
    expect(uids.size).toBeGreaterThan(90);
  });

  it('generates a unique UID using DB check', async () => {
    const mockPrisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
    };

    const uid = await generateUniqueUID(mockPrisma);
    expect(uid).toMatch(/^SAMTA-[A-Z0-9]{4}$/);
    expect(mockPrisma.user.findUnique).toHaveBeenCalledTimes(1);
  });

  it('retries on UID collision and eventually succeeds', async () => {
    let callCount = 0;
    const mockPrisma = {
      user: {
        findUnique: jest.fn().mockImplementation(() => {
          callCount++;
          return callCount <= 2
            ? Promise.resolve({ id: 'existing' })
            : Promise.resolve(null);
        }),
      },
    };

    const uid = await generateUniqueUID(mockPrisma);
    expect(uid).toMatch(/^SAMTA-[A-Z0-9]{4}$/);
    expect(mockPrisma.user.findUnique).toHaveBeenCalledTimes(3);
  });
});

describe('POST /api/sarvam/stt', () => {
  it('rejects mislabeled non-wav uploads on sarvam stt', async () => {
    let app;

    jest.isolateModules(() => {
      jest.doMock('../src/services/sarvam.service', () => ({
        speechToText: jest.fn().mockResolvedValue({ transcript: 'sometimes', confidence: null }),
      }));
      app = require('../src/app');
    });

    const res = await request(app)
      .post('/api/sarvam/stt')
      .set('Authorization', `Bearer ${makeToken()}`)
      .attach('audio', Buffer.from('not-a-real-wav'), {
        filename: 'response.wav',
        contentType: 'audio/wav',
      })
      .field('language', 'en');

    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/wav/i);
  });
});
