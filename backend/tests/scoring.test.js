/**
 * tests/scoring.test.js
 *
 * Unit tests for scoring.service.js.
 * Pure logic tests — no mocks needed.
 */

require('./setup');

const {
  mapTranscriptToScore,
  applyReverseScore,
  isClarificationRequest,
  getRandomAckKey,
  getRandomRetryKey,
  ACK_COUNTS,
  RETRY_COUNT,
} = require('../src/services/scoring.service');

// ─── mapTranscriptToScore ─────────────────────────────────────────────────────

describe('mapTranscriptToScore — English', () => {
  it('should return 0 for "never"', () => {
    expect(mapTranscriptToScore('never', 'en')).toBe(0);
  });

  it('should return 0 for "not at all"', () => {
    expect(mapTranscriptToScore('not at all really', 'en')).toBe(0);
  });

  it('should return 1 for "almost never"', () => {
    expect(mapTranscriptToScore('almost never honestly', 'en')).toBe(1);
  });

  it('should return 1 for "rarely"', () => {
    expect(mapTranscriptToScore('I rarely feel that', 'en')).toBe(1);
  });

  it('should return 2 for "sometimes"', () => {
    expect(mapTranscriptToScore('sometimes I do', 'en')).toBe(2);
  });

  it('should return 2 for "occasionally"', () => {
    expect(mapTranscriptToScore('occasionally that happens', 'en')).toBe(2);
  });

  it('should return 3 for "often"', () => {
    expect(mapTranscriptToScore('I feel it often', 'en')).toBe(3);
  });

  it('should return 3 for "frequently"', () => {
    expect(mapTranscriptToScore('frequently yes', 'en')).toBe(3);
  });

  it('should return 4 for "very often"', () => {
    expect(mapTranscriptToScore('very often', 'en')).toBe(4);
  });

  it('should return 4 for "always"', () => {
    expect(mapTranscriptToScore('always', 'en')).toBe(4);
  });

  it('should return null for unrecognised input', () => {
    expect(mapTranscriptToScore('umm I dont know', 'en')).toBeNull();
  });

  it('should return null for empty string', () => {
    expect(mapTranscriptToScore('', 'en')).toBeNull();
  });

  it('"almost never" should score 1, not 0 (longer phrase wins over "never")', () => {
    // "almost never" contains "never" — higher score phrases checked first
    // so 1 should win over 0
    expect(mapTranscriptToScore('almost never', 'en')).toBe(1);
  });
});

describe('mapTranscriptToScore — Hindi', () => {
  it('should return 0 for "kabhi nahi"', () => {
    expect(mapTranscriptToScore('kabhi nahi', 'hi')).toBe(0);
  });

  it('should return 1 for "bahut kam"', () => {
    expect(mapTranscriptToScore('bahut kam hota hai', 'hi')).toBe(1);
  });

  it('should return 2 for "kabhi kabhi"', () => {
    expect(mapTranscriptToScore('kabhi kabhi', 'hi')).toBe(2);
  });

  it('should return 3 for "aksar"', () => {
    expect(mapTranscriptToScore('aksar hota hai', 'hi')).toBe(3);
  });

  it('should return 4 for "hamesha"', () => {
    expect(mapTranscriptToScore('hamesha', 'hi')).toBe(4);
  });

  it('should return null for unrecognised Hindi input', () => {
    expect(mapTranscriptToScore('kya bol rahe ho', 'hi')).toBeNull();
  });
});

// ─── applyReverseScore ────────────────────────────────────────────────────────

describe('applyReverseScore', () => {
  it('applyReverseScore(0) → 4', () => {
    expect(applyReverseScore(0)).toBe(4);
  });

  it('applyReverseScore(1) → 3', () => {
    expect(applyReverseScore(1)).toBe(3);
  });

  it('applyReverseScore(2) → 2', () => {
    expect(applyReverseScore(2)).toBe(2);
  });

  it('applyReverseScore(3) → 1', () => {
    expect(applyReverseScore(3)).toBe(1);
  });

  it('applyReverseScore(4) → 0', () => {
    expect(applyReverseScore(4)).toBe(0);
  });
});

// ─── isClarificationRequest ───────────────────────────────────────────────────

describe('isClarificationRequest', () => {
  it('returns true for "what does that mean?" in EN', () => {
    expect(isClarificationRequest('what does that mean?', 'en')).toBe(true);
  });

  it('returns true for "can you explain" in EN', () => {
    expect(isClarificationRequest('can you explain please', 'en')).toBe(true);
  });

  it('returns true for "sorry I didn\'t understand" in EN', () => {
    expect(isClarificationRequest("sorry I didn't understand", 'en')).toBe(true);
  });

  it('returns false for "sometimes" in EN (scored answer)', () => {
    expect(isClarificationRequest('sometimes', 'en')).toBe(false);
  });

  it('returns false for "often" in EN', () => {
    expect(isClarificationRequest('often', 'en')).toBe(false);
  });

  it('returns true for "matlab" in HI', () => {
    expect(isClarificationRequest('matlab kya hai', 'hi')).toBe(true);
  });

  it('returns false for "kabhi kabhi" in HI (scored answer)', () => {
    expect(isClarificationRequest('kabhi kabhi', 'hi')).toBe(false);
  });

  it('returns false for empty string', () => {
    expect(isClarificationRequest('', 'en')).toBe(false);
  });
});

// ─── getRandomAckKey ──────────────────────────────────────────────────────────

describe('getRandomAckKey', () => {
  it('returns an ack key in ack_1..ack_6 range for EN', () => {
    const key = getRandomAckKey('en');
    expect(key).toMatch(/^ack_[1-6]$/);
  });

  it('returns an ack key in ack_1..ack_5 range for HI', () => {
    const key = getRandomAckKey('hi');
    expect(key).toMatch(/^ack_[1-5]$/);
  });

  it('falls back to EN count for unknown language', () => {
    const key = getRandomAckKey('fr');
    expect(key).toMatch(/^ack_[1-6]$/);
  });

  it('EN ack keys never exceed ack_6 over 100 calls', () => {
    for (let i = 0; i < 100; i++) {
      expect(getRandomAckKey('en')).toMatch(/^ack_[1-6]$/);
    }
  });

  it('HI ack keys never exceed ack_5 over 100 calls', () => {
    for (let i = 0; i < 100; i++) {
      expect(getRandomAckKey('hi')).toMatch(/^ack_[1-5]$/);
    }
  });
});

// ─── getRandomRetryKey ────────────────────────────────────────────────────────

describe('getRandomRetryKey', () => {
  it('returns a retry key in retry_1..retry_3 range', () => {
    const key = getRandomRetryKey();
    expect(key).toMatch(/^retry_[1-3]$/);
  });

  it('retry keys never exceed retry_3 over 100 calls', () => {
    for (let i = 0; i < 100; i++) {
      expect(getRandomRetryKey()).toMatch(/^retry_[1-3]$/);
    }
  });

  it('ACK_COUNTS matches expected file counts', () => {
    expect(ACK_COUNTS.en).toBe(6);
    expect(ACK_COUNTS.hi).toBe(5);
  });

  it('RETRY_COUNT matches expected file count', () => {
    expect(RETRY_COUNT).toBe(3);
  });
});
