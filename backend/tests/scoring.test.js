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
  getRandomAck,
  ACK_POOL,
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

// ─── getRandomAck ─────────────────────────────────────────────────────────────

describe('getRandomAck', () => {
  it('returns a string from the EN ACK_POOL', () => {
    const ack = getRandomAck('en');
    expect(typeof ack).toBe('string');
    expect(ACK_POOL.en).toContain(ack);
  });

  it('returns a string from the HI ACK_POOL', () => {
    const ack = getRandomAck('hi');
    expect(typeof ack).toBe('string');
    expect(ACK_POOL.hi).toContain(ack);
  });

  it('falls back to EN pool for unknown language', () => {
    const ack = getRandomAck('fr');
    expect(ACK_POOL.en).toContain(ack);
  });
});
