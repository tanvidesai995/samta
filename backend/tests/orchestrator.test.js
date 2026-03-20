/**
 * tests/orchestrator.test.js
 *
 * Unit tests for orchestrator.service.js.
 * Mocks sarvam-chat.service.js to avoid real LLM calls.
 */

require('./setup');

// Mock the LLM service — must be done before requiring orchestrator
jest.mock('../src/services/sarvam-chat.service');
const { chat } = require('../src/services/sarvam-chat.service');

const { classifyTurn } = require('../src/services/orchestrator.service');
const { ACK_POOL } = require('../src/services/scoring.service');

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

beforeEach(() => {
  jest.clearAllMocks();
});

// ─── Tier 1 ───────────────────────────────────────────────────────────────────

describe('Tier 1 — clear keyword match', () => {
  it('returns Tier 1 for "sometimes" with no LLM call', async () => {
    const result = await classifyTurn({
      transcript: 'sometimes',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(2);
    expect(result.isScored).toBe(true);
    expect(ACK_POOL.en).toContain(result.responseText);
    expect(chat).not.toHaveBeenCalled();
  });

  it('returns Tier 1 for "never" in EN', async () => {
    const result = await classifyTurn({
      transcript: 'never',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(0);
    expect(result.isScored).toBe(true);
    expect(chat).not.toHaveBeenCalled();
  });

  it('returns Tier 1 for "always" in EN', async () => {
    const result = await classifyTurn({
      transcript: 'always',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(4);
    expect(result.isScored).toBe(true);
    expect(chat).not.toHaveBeenCalled();
  });

  it('raw score is returned as-is from classifyTurn (caller applies reverse scoring)', async () => {
    // classifyTurn returns the raw score — session controller applies applyReverseScore
    const result = await classifyTurn({
      transcript: 'never',
      language: 'en',
      question: MOCK_QUESTION_EN_REVERSED,
      retryCount: 0,
    });

    expect(result.tier).toBe(1);
    expect(result.score).toBe(0); // raw score — controller applies 4 - score for isReversed
    expect(result.isScored).toBe(true);
  });
});

// ─── Tier 2 ───────────────────────────────────────────────────────────────────

describe('Tier 2 — no keyword, retryCount < 2', () => {
  it('returns Tier 2 retry prompt at retryCount=0, no LLM call', async () => {
    const result = await classifyTurn({
      transcript: 'umm I think maybe',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(2);
    expect(result.score).toBeNull();
    expect(result.isScored).toBe(false);
    expect(result.responseText).toBeTruthy();
    expect(chat).not.toHaveBeenCalled();
  });

  it('returns Tier 2 retry prompt at retryCount=1, no LLM call', async () => {
    const result = await classifyTurn({
      transcript: 'hmm hard to say',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 1,
    });

    expect(result.tier).toBe(2);
    expect(result.score).toBeNull();
    expect(result.isScored).toBe(false);
    expect(chat).not.toHaveBeenCalled();
  });
});

// ─── Tier 3 — exhausted retries ───────────────────────────────────────────────

describe('Tier 3 — retryCount >= 2', () => {
  it('calls LLM when retryCount=2 and no keyword match', async () => {
    chat.mockResolvedValue('Let me explain the question for you...');

    const result = await classifyTurn({
      transcript: 'Honestly I am not sure',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 2,
    });

    expect(result.tier).toBe(3);
    expect(result.score).toBeNull();
    expect(result.isScored).toBe(false);
    expect(result.responseText).toBe('Let me explain the question for you...');
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('calls LLM when retryCount > 2', async () => {
    chat.mockResolvedValue('Here is a clarification...');

    const result = await classifyTurn({
      transcript: 'still confused',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 5,
    });

    expect(result.tier).toBe(3);
    expect(chat).toHaveBeenCalledTimes(1);
  });
});

// ─── Tier 3 — clarification detected ─────────────────────────────────────────

describe('Tier 3 — clarification request detected', () => {
  it('calls LLM when clarification is detected at retryCount=0 (regardless of retryCount)', async () => {
    chat.mockResolvedValue('This question asks how often you felt stressed...');

    const result = await classifyTurn({
      transcript: 'what does that mean?',
      language: 'en',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(3);
    expect(result.score).toBeNull();
    expect(result.isScored).toBe(false);
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('calls LLM when "explain" is detected even at retryCount=0', async () => {
    chat.mockResolvedValue('Yeh sawaal puchhta hai...');

    const result = await classifyTurn({
      transcript: 'samjhao please',
      language: 'hi',
      question: MOCK_QUESTION_EN,
      retryCount: 0,
    });

    expect(result.tier).toBe(3);
    expect(chat).toHaveBeenCalledTimes(1);
  });
});
