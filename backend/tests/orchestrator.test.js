/**
 * tests/orchestrator.test.js
 *
 * Unit tests for orchestrator.service.js.
 * Verifies that classifyTurn returns the correct tier, score, audioKey, and isScored.
 */

require('./setup');

const { classifyTurn } = require('../src/services/orchestrator.service');

const MOCK_QUESTION_EN = {
  textEn: 'In the last month, how often have you been upset?',
  textHi: 'Pichhle mahine mein, kitni baar aap pareshan hue?',
  isReversed: false,
};

const MOCK_QUESTION_EN_REVERSED = {
  textEn: 'In the last month, how often have you felt confident?',
  textHi: 'Pichhle mahine mein, kitni baar aap confident rahe?',
  isReversed: true,
};

// ─── Tier 1 ───────────────────────────────────────────────────────────────────

describe('Tier 1 — clear keyword match', () => {
  it('returns Tier 1 for "sometimes"', () => {
    const result = classifyTurn({
      transcript: 'sometimes',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(2);
    expect(result.isScored).toBe(true);
    expect(result.audioKey).toMatch(/^ack_[1-6]$/);
  });

  it('returns Tier 1 for digit "2"', () => {
    const result = classifyTurn({
      transcript: '2',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(2);
    expect(result.isScored).toBe(true);
  });

  it('returns Tier 1 for "never" → score 0', () => {
    const result = classifyTurn({
      transcript: 'never',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(0);
    expect(result.isScored).toBe(true);
  });

  it('returns Tier 1 for digit "0" → score 0', () => {
    const result = classifyTurn({
      transcript: '0',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(0);
    expect(result.isScored).toBe(true);
  });

  it('returns Tier 1 for "always" → score 4', () => {
    const result = classifyTurn({
      transcript: 'always',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(4);
    expect(result.isScored).toBe(true);
  });

  it('returns Tier 1 for digit "4" → score 4', () => {
    const result = classifyTurn({
      transcript: '4',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(4);
    expect(result.isScored).toBe(true);
  });

  it('raw score is returned as-is (caller applies reverse scoring)', () => {
    const result = classifyTurn({
      transcript: 'never',
      language: 'en',
      question: MOCK_QUESTION_EN_REVERSED,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(0); // raw score — controller applies 4 - score for isReversed
    expect(result.isScored).toBe(true);
  });

  it('returns Tier 1 for Hindi digit "2"', () => {
    const result = classifyTurn({
      transcript: '2',
      language: 'hi',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(2);
    expect(result.isScored).toBe(true);
  });

  it('Tier 1 audioKey is always a valid ack key', () => {
    const results = Array.from({ length: 20 }, () =>
      classifyTurn({ transcript: 'sometimes', language: 'en', question: MOCK_QUESTION_EN, retryCount: 0 })
    );
    results.forEach((r) => expect(r.audioKey).toMatch(/^ack_[1-6]$/));
  });

  it('Hindi Tier 1 audioKey is within ack_1 to ack_5 range', () => {
    const results = Array.from({ length: 20 }, () =>
      classifyTurn({ transcript: '2', language: 'hi', question: MOCK_QUESTION_EN, retryCount: 0 })
    );
    results.forEach((r) => expect(r.audioKey).toMatch(/^ack_[1-5]$/));
  });
});

// ─── Tier 2 ───────────────────────────────────────────────────────────────────

describe('Tier 2 — no keyword match, retryCount < 4', () => {
  it('returns Tier 2 at retryCount=0', () => {
    const result = classifyTurn({
      transcript: 'umm I think maybe',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(2);
    expect(result.score).toBeNull();
    expect(result.isScored).toBe(false);
    expect(result.audioKey).toMatch(/^retry_[1-3]$/);
  });

  it('returns Tier 2 at retryCount=1', () => {
    const result = classifyTurn({
      transcript: 'hmm hard to say',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 1,
    });

    expect(result.tier).toBe(2);
    expect(result.score).toBeNull();
    expect(result.isScored).toBe(false);
  });

  it('returns Tier 2 at retryCount=3 (still under threshold of 4)', () => {
    const result = classifyTurn({
      transcript: 'not sure at all',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 3,
    });

    expect(result.tier).toBe(2);
    expect(result.score).toBeNull();
    expect(result.isScored).toBe(false);
  });

  it('audioKey is a retry key', () => {
    const result = classifyTurn({
      transcript: 'umm',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.audioKey).toMatch(/^retry_[1-3]$/);
  });

  it('Tier 2 audioKey varies across multiple calls (randomised)', () => {
    const keys = new Set(
      Array.from({ length: 30 }, () =>
        classifyTurn({ transcript: 'umm', language: 'en', question: MOCK_QUESTION_EN, retryCount: 0 }).audioKey
      )
    );
    // With 30 samples and 3 possible values, we should see more than 1 unique key
    expect(keys.size).toBeGreaterThan(1);
  });
});

// ─── Tier 3 — exhausted retries (no LLM) ─────────────────────────────────────

describe('Tier 3 — retryCount >= 4, static scale reminder (no LLM)', () => {
  it('returns Tier 3 at retryCount=4 with scale_reminder audioKey', () => {
    const result = classifyTurn({
      transcript: 'Honestly I am not sure',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 4,
    });

    expect(result.tier).toBe(3);
    expect(result.score).toBeNull();
    expect(result.isScored).toBe(false);
    expect(result.audioKey).toBe('scale_reminder');
  });

  it('returns Tier 3 at retryCount=5', () => {
    const result = classifyTurn({
      transcript: 'still confused',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 5,
    });

    expect(result.tier).toBe(3);
    expect(result.score).toBeNull();
    expect(result.isScored).toBe(false);
  });

  it('returns Tier 3 for Hindi — audioKey is still "scale_reminder"', () => {
    const result = classifyTurn({
      transcript: 'theek hai bhai',
      language: 'hi',
      question: MOCK_QUESTION_EN,
      retryCount: 4,
    });

    expect(result.tier).toBe(3);
    expect(result.audioKey).toBe('scale_reminder');
  });

  it('transcript containing clarification words is now treated as Tier 2 (no LLM fallback)', () => {
    // "what does that mean" — no longer triggers LLM, just treated as unmatched transcript
    const result = classifyTurn({
      transcript: 'what does that mean?',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    // No score match, retryCount=0 → Tier 2
    expect(result.tier).toBe(2);
    expect(result.isScored).toBe(false);
  });
});
