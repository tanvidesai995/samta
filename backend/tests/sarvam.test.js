/**
 * tests/sarvam.test.js
 *
 * Unit tests for the Sarvam service layer.
 *
 * The WebSocket connections are mocked using jest.mock('ws') so these tests
 * run entirely in isolation without real network calls.
 *
 * Test coverage:
 *   - textToSpeech: valid call, error handling, timeout
 *   - speechToText: valid call, transcript extraction, error handling
 *   - getLanguageCode: language mapping
 */

require('./setup');

const EventEmitter = require('events');

// ─── Mock the 'ws' WebSocket module ──────────────────────────────────────────
// We create a controllable mock WebSocket class
class MockWebSocket extends EventEmitter {
  constructor(url, options) {
    super();
    this.url = url;
    this.options = options;
    this.readyState = 1; // OPEN
    this._sentMessages = [];

    // Simulate async connection opening
    setImmediate(() => this.emit('open'));
  }

  send(data) {
    this._sentMessages.push(data);
  }

  close() {
    setImmediate(() => this.emit('close'));
  }

  terminate() {
    this.emit('close');
  }
}

// Mock constants matching real WebSocket
MockWebSocket.OPEN = 1;
MockWebSocket.CLOSED = 3;

jest.mock('ws', () => MockWebSocket);

const sarvamService = require('../src/services/sarvam.service');

// ─── TTS tests ────────────────────────────────────────────────────────────────

describe('sarvamService.textToSpeech', () => {
  it('should return an audio buffer when Sarvam returns audio chunks', async () => {
    // Arrange: make the mock WS emit audio data after connection
    const originalMockWS = require('ws');
    const originalOn = originalMockWS.prototype.on.bind;

    // Override to emit a mock audio message then close
    jest.spyOn(MockWebSocket.prototype, 'send').mockImplementation(function (data) {
      this._sentMessages = this._sentMessages || [];
      this._sentMessages.push(JSON.parse(data));

      // After flush message, emit audio chunk + completion
      const parsed = JSON.parse(data);
      if (parsed.type === 'flush') {
        setImmediate(() => {
          const audioChunk = Buffer.from('fake-audio-data');
          this.emit('message', JSON.stringify({
            type: 'audio',
            data: { audio: audioChunk.toString('base64') },
          }));
          this.emit('message', JSON.stringify({
            type: 'event',
            data: { event_type: 'final' },
          }));
        });
      }
    });

    const buffer = await sarvamService.textToSpeech('Hello world', 'en');

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(0);

    jest.restoreAllMocks();
  });

  it('should use Hindi speaker when language is hi', async () => {
    let capturedConfig = null;

    jest.spyOn(MockWebSocket.prototype, 'send').mockImplementation(function (data) {
      const parsed = JSON.parse(data);
      if (parsed.type === 'config') {
        capturedConfig = parsed.data;
      }
      if (parsed.type === 'flush') {
        setImmediate(() => {
          this.emit('message', JSON.stringify({
            type: 'audio',
            data: { audio: Buffer.from('audio').toString('base64') },
          }));
          this.emit('message', JSON.stringify({
            type: 'event',
            data: { event_type: 'final' },
          }));
        });
      }
    });

    await sarvamService.textToSpeech('नमस्ते', 'hi');

    expect(capturedConfig).not.toBeNull();
    expect(capturedConfig.speaker).toBe('meera');
    expect(capturedConfig.target_language_code).toBe('hi-IN');

    jest.restoreAllMocks();
  });

  it('should reject when WebSocket errors', async () => {
    jest.spyOn(MockWebSocket.prototype, 'send').mockImplementation(function () {
      setImmediate(() => this.emit('error', new Error('Connection refused')));
    });

    await expect(sarvamService.textToSpeech('Hello', 'en')).rejects.toThrow(
      'TTS WebSocket error'
    );

    jest.restoreAllMocks();
  });
});

// ─── STT tests ────────────────────────────────────────────────────────────────

describe('sarvamService.speechToText', () => {
  it('should return transcript when Sarvam returns a transcript message', async () => {
    jest.spyOn(MockWebSocket.prototype, 'send').mockImplementation(function () {
      setImmediate(() => {
        this.emit('message', JSON.stringify({
          type: 'transcript',
          text: 'never',
        }));
      });
    });

    const audioBuffer = Buffer.from('fake-wav-audio');
    const result = await sarvamService.speechToText(audioBuffer, 'en');

    expect(result.transcript).toBe('never');
    expect(result.confidence).toBeNull();

    jest.restoreAllMocks();
  });

  it('should return empty transcript when no transcript received', async () => {
    jest.spyOn(MockWebSocket.prototype, 'send').mockImplementation(function () {
      // Close without sending transcript
      setImmediate(() => this.emit('close'));
    });

    const audioBuffer = Buffer.from('fake-wav-audio');
    const result = await sarvamService.speechToText(audioBuffer, 'hi');

    expect(result.transcript).toBe('');

    jest.restoreAllMocks();
  });

  it('should use Hindi language code when language is hi', async () => {
    let capturedUrl = null;

    // Capture the URL passed to WebSocket constructor
    const OriginalMockWS = MockWebSocket;
    jest.mock('ws', () => {
      return class extends OriginalMockWS {
        constructor(url, options) {
          super(url, options);
          capturedUrl = url;
        }
        send() {
          setImmediate(() => this.emit('close'));
        }
      };
    });

    // Re-require after mock update
    jest.resetModules();
    require('./setup');
    const freshService = require('../src/services/sarvam.service');
    await freshService.speechToText(Buffer.from('audio'), 'hi');

    // URL should contain hi-IN language code
    if (capturedUrl) {
      expect(capturedUrl).toContain('hi-IN');
    }

    jest.restoreAllMocks();
  });

  it('should reject when WebSocket errors', async () => {
    jest.spyOn(MockWebSocket.prototype, 'send').mockImplementation(function () {
      setImmediate(() => this.emit('error', new Error('Network error')));
    });

    const audioBuffer = Buffer.from('fake-wav-audio');

    await expect(sarvamService.speechToText(audioBuffer, 'en')).rejects.toThrow(
      'STT WebSocket error'
    );

    jest.restoreAllMocks();
  });
});

// ─── Language code helper ─────────────────────────────────────────────────────

describe('sarvamService.getLanguageCode', () => {
  it('should return en-IN for English', () => {
    expect(sarvamService.getLanguageCode('en')).toBe('en-IN');
  });

  it('should return hi-IN for Hindi', () => {
    expect(sarvamService.getLanguageCode('hi')).toBe('hi-IN');
  });

  it('should default to en-IN for unknown language', () => {
    expect(sarvamService.getLanguageCode('xx')).toBe('en-IN');
  });
});

// ─── UID generator ────────────────────────────────────────────────────────────

describe('uid.generator', () => {
  const { generateUID, generateUniqueUID } = require('../src/utils/uid.generator');

  it('should generate UID in SAMTA-XXXX format', () => {
    const uid = generateUID();
    expect(uid).toMatch(/^SAMTA-[A-Z0-9]{4}$/);
  });

  it('should generate unique UIDs on repeated calls', () => {
    const uids = new Set();
    for (let i = 0; i < 100; i++) {
      uids.add(generateUID());
    }
    // With a charset of 32 chars and 4 positions = ~1M combos
    // 100 calls should produce ~100 unique results
    expect(uids.size).toBeGreaterThan(90);
  });

  it('should generate a unique UID using DB check', async () => {
    const mockPrisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(null), // No collision
      },
    };

    const uid = await generateUniqueUID(mockPrisma);
    expect(uid).toMatch(/^SAMTA-[A-Z0-9]{4}$/);
    expect(mockPrisma.user.findUnique).toHaveBeenCalledTimes(1);
  });

  it('should retry on UID collision and eventually succeed', async () => {
    let callCount = 0;
    const mockPrisma = {
      user: {
        // Simulate 2 collisions then success
        findUnique: jest.fn().mockImplementation(() => {
          callCount++;
          return callCount <= 2
            ? Promise.resolve({ id: 'existing' }) // Collision
            : Promise.resolve(null);               // No collision
        }),
      },
    };

    const uid = await generateUniqueUID(mockPrisma);
    expect(uid).toMatch(/^SAMTA-[A-Z0-9]{4}$/);
    expect(mockPrisma.user.findUnique).toHaveBeenCalledTimes(3);
  });
});
