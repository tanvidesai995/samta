/**
 * tests/e2e-workflow.test.js
 *
 * End-to-end session workflow tests.
 * Uses the REAL orchestrator + scoring (not mocked) — only Prisma and Sarvam are mocked.
 * Verifies: answer storage, reverse scoring, totalScore calculation, audioSequence shape.
 *
 * PSS-10 reverse-scored items: Q4, Q5, Q7, Q8 (isReversed = true)
 * Formula: finalScore = isReversed ? 4 - rawScore : rawScore
 *
 * Full 10-turn scenario with known inputs:
 *   Q1  never     → rawScore=0, stored=0
 *   Q2  rarely    → rawScore=1, stored=1
 *   Q3  sometimes → rawScore=2, stored=2
 *   Q4  often     → rawScore=3, stored=1  (reversed: 4-3=1)
 *   Q5  always    → rawScore=4, stored=0  (reversed: 4-4=0)
 *   Q6  2         → rawScore=2, stored=2
 *   Q7  0         → rawScore=0, stored=4  (reversed: 4-0=4)
 *   Q8  never     → rawScore=0, stored=4  (reversed: 4-0=4)
 *   Q9  sometimes → rawScore=2, stored=2
 *   Q10 often     → rawScore=3, stored=3
 *   Expected totalScore = 0+1+2+1+0+2+4+4+2+3 = 19
 */

require('./setup');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');

// ─── PSS-10 questions with correct isReversed flags ───────────────────────────
const QUESTIONS = [
  { id: 'q1',  orderIndex: 1,  textEn: 'Q1',  textHi: 'Q1',  isReversed: false },
  { id: 'q2',  orderIndex: 2,  textEn: 'Q2',  textHi: 'Q2',  isReversed: false },
  { id: 'q3',  orderIndex: 3,  textEn: 'Q3',  textHi: 'Q3',  isReversed: false },
  { id: 'q4',  orderIndex: 4,  textEn: 'Q4',  textHi: 'Q4',  isReversed: true  },
  { id: 'q5',  orderIndex: 5,  textEn: 'Q5',  textHi: 'Q5',  isReversed: true  },
  { id: 'q6',  orderIndex: 6,  textEn: 'Q6',  textHi: 'Q6',  isReversed: false },
  { id: 'q7',  orderIndex: 7,  textEn: 'Q7',  textHi: 'Q7',  isReversed: true  },
  { id: 'q8',  orderIndex: 8,  textEn: 'Q8',  textHi: 'Q8',  isReversed: true  },
  { id: 'q9',  orderIndex: 9,  textEn: 'Q9',  textHi: 'Q9',  isReversed: false },
  { id: 'q10', orderIndex: 10, textEn: 'Q10', textHi: 'Q10', isReversed: false },
];

// ─── Shared mutable state (referenced by mock closures) ───────────────────────
const state = {
  questionIndex: 0,
  responses: {},  // { questionId: finalScore }
  status: 'IN_PROGRESS',
  totalScore: null,
};

// ─── Mock Prisma with stateful implementations ────────────────────────────────
jest.mock('@prisma/client', () => {
  const instance = {
    session: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    question: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    response: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn(),
    },
    $disconnect: jest.fn(),
  };
  return { PrismaClient: jest.fn(() => instance) };
});

// ─── Mock Sarvam (STT only) ───────────────────────────────────────────────────
jest.mock('../src/services/sarvam.service');
const sarvamService = require('../src/services/sarvam.service');

const { PrismaClient } = require('@prisma/client');
const mockPrisma = new PrismaClient();
const app = require('../src/app');

function makeToken() {
  return jwt.sign(
    { sub: 'user-e2e', uid: 'SAMTA-E2E', name: 'E2E User', role: 'user' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}
const TOKEN = makeToken();

// ─── Reset state and configure mock implementations before each test ──────────
beforeEach(() => {
  jest.clearAllMocks();

  // Reset state
  state.questionIndex = 0;
  state.responses = {};
  state.status = 'IN_PROGRESS';
  state.totalScore = null;

  // STT: return empty by default (tests use text path)
  sarvamService.speechToText.mockResolvedValue({ transcript: '' });

  // Session mocks
  mockPrisma.session.findFirst.mockResolvedValue(null);
  mockPrisma.session.create.mockResolvedValue({
    id: 'e2e-session', userId: 'user-e2e', language: 'en',
    status: 'IN_PROGRESS', currentQuestionIndex: 0,
  });
  mockPrisma.session.findUnique.mockImplementation(({ where }) => {
    if (where.id === 'e2e-session') {
      return Promise.resolve({
        id: 'e2e-session', userId: 'user-e2e', language: 'en',
        status: state.status, currentQuestionIndex: state.questionIndex,
      });
    }
    return Promise.resolve(null);
  });
  mockPrisma.session.update.mockImplementation(({ data }) => {
    if (data.status !== undefined) state.status = data.status;
    if (data.currentQuestionIndex !== undefined) state.questionIndex = data.currentQuestionIndex;
    if (data.totalScore !== undefined) state.totalScore = data.totalScore;
    return Promise.resolve({ id: 'e2e-session', ...data });
  });

  // Question mocks
  mockPrisma.question.findMany.mockResolvedValue(QUESTIONS);
  mockPrisma.question.findUnique.mockImplementation(({ where }) => {
    const q = QUESTIONS.find((q) => q.orderIndex === where.orderIndex);
    return Promise.resolve(q || null);
  });

  // Response mocks
  mockPrisma.response.findUnique.mockResolvedValue(null); // default: no prior response
  mockPrisma.response.upsert.mockImplementation(({ create }) => {
    if (create.rawScore !== undefined) {
      state.responses[create.questionId] = create.rawScore;
    }
    return Promise.resolve({ id: 'resp', ...create });
  });
  mockPrisma.response.findMany.mockImplementation(() =>
    Promise.resolve(Object.values(state.responses).map((rawScore) => ({ rawScore })))
  );
});

// ─── Helper: submit a text-based turn ────────────────────────────────────────
async function submitText(text, lang = 'en') {
  return request(app)
    .post('/api/sessions/e2e-session/turn')
    .set('Authorization', `Bearer ${TOKEN}`)
    .field('text', text)
    .field('language', lang);
}

// ─── Full 10-question session ─────────────────────────────────────────────────

describe('E2E: full 10-question session — scoring and DB state', () => {
  const TURNS = [
    { text: 'never',     expectedScore: 0  }, // Q1 not reversed
    { text: 'rarely',    expectedScore: 1  }, // Q2 not reversed
    { text: 'sometimes', expectedScore: 2  }, // Q3 not reversed
    { text: 'often',     expectedScore: 1  }, // Q4 reversed (4-3=1)
    { text: 'always',    expectedScore: 0  }, // Q5 reversed (4-4=0)
    { text: '2',         expectedScore: 2  }, // Q6 not reversed
    { text: '0',         expectedScore: 4  }, // Q7 reversed (4-0=4)
    { text: 'never',     expectedScore: 4  }, // Q8 reversed (4-0=4)
    { text: 'sometimes', expectedScore: 2  }, // Q9 not reversed
    { text: 'often',     expectedScore: 3  }, // Q10 not reversed
  ];
  const EXPECTED_TOTAL = 19;

  it('each turn returns tier:1, correct finalScore, and increments questionIndex', async () => {
    for (let i = 0; i < TURNS.length - 1; i++) {
      const { text, expectedScore } = TURNS[i];
      const res = await submitText(text);

      expect(res.status).toBe(200, `Turn ${i + 1} failed`);
      expect(res.body.tier).toBe(1);
      expect(res.body.score).toBe(expectedScore);
      expect(res.body.questionIndex).toBe(i + 1);
      expect(res.body.isComplete).toBe(false);
    }
  });

  it('10th turn returns isComplete:true and correct totalScore', async () => {
    // Run first 9 turns to advance state
    for (let i = 0; i < 9; i++) {
      await submitText(TURNS[i].text);
    }

    // Submit the 10th turn
    const res = await submitText(TURNS[9].text);

    expect(res.status).toBe(200);
    expect(res.body.isComplete).toBe(true);
    expect(res.body.totalScore).toBe(EXPECTED_TOTAL);
    expect(res.body.questionIndex).toBe(10);
  });

  it('10th turn audioSequence contains only ack key (complete.wav plays on CompletePage)', async () => {
    for (let i = 0; i < 9; i++) {
      await submitText(TURNS[i].text);
    }
    const res = await submitText(TURNS[9].text);

    expect(res.body.audioSequence).toHaveLength(1);
    expect(res.body.audioSequence[0]).toMatch(/^ack_[1-6]$/);
  });

  it('session status is updated to COMPLETED in DB after 10th turn', async () => {
    for (const turn of TURNS) {
      await submitText(turn.text);
    }
    expect(state.status).toBe('COMPLETED');
  });

  it('all 10 response upserts are called with correct finalScore', async () => {
    for (const turn of TURNS) {
      await submitText(turn.text);
    }
    const storedScores = Object.values(state.responses);
    expect(storedScores).toHaveLength(10);
    expect(storedScores.reduce((s, v) => s + v, 0)).toBe(EXPECTED_TOTAL);
  });
});

// ─── Retry scenario ───────────────────────────────────────────────────────────

describe('E2E: Tier 2 retry then correct answer', () => {
  it('unrecognised answer → Tier 2, questionIndex unchanged', async () => {
    const res = await submitText('umm I dunno');

    expect(res.status).toBe(200);
    expect(res.body.tier).toBe(2);
    expect(res.body.score).toBeNull();
    expect(res.body.questionIndex).toBe(0); // unchanged
    expect(res.body.isComplete).toBe(false);
    expect(res.body.audioSequence[0]).toMatch(/^retry_[1-3]$/);
    expect(res.body.audioSequence[1]).toBe('question_1'); // re-ask same question
  });

  it('after retry, correct answer → Tier 1, questionIndex advances', async () => {
    // First: retry
    mockPrisma.response.findUnique.mockResolvedValueOnce(null);
    await submitText('umm I dunno');

    // Now findUnique returns the retry response (retryCount=1)
    mockPrisma.response.findUnique.mockResolvedValueOnce({ retryCount: 1 });
    const res = await submitText('sometimes');

    expect(res.status).toBe(200);
    expect(res.body.tier).toBe(1);
    expect(res.body.score).toBe(2);
    expect(res.body.questionIndex).toBe(1);
  });
});

// ─── Tier 3 scale reminder ───────────────────────────────────────────────────

describe('E2E: Tier 3 scale reminder after 4 retries', () => {
  it('after 4 retries, unrecognised answer → Tier 3 with scale_reminder', async () => {
    // Pre-set retryCount=4 for the existing response
    mockPrisma.response.findUnique.mockResolvedValueOnce({ retryCount: 4 });

    const res = await submitText('hmm that is a tough question');

    expect(res.status).toBe(200);
    expect(res.body.tier).toBe(3);
    expect(res.body.score).toBeNull();
    expect(res.body.audioSequence[0]).toBe('scale_reminder');
    expect(res.body.audioSequence[1]).toBe('question_1'); // re-ask same question
  });
});

// ─── Audio upload (STT) code path ────────────────────────────────────────────

describe('E2E: audio upload path invokes STT', () => {
  it('submitting a WAV file calls speechToText and uses transcript for scoring', async () => {
    const wavBuffer = fs.readFileSync(
      path.join(__dirname, 'fixtures/silence_500ms.wav')
    );
    sarvamService.speechToText.mockResolvedValue({ transcript: 'sometimes' });

    const res = await request(app)
      .post('/api/sessions/e2e-session/turn')
      .set('Authorization', `Bearer ${TOKEN}`)
      .attach('audio', wavBuffer, { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(200);
    expect(sarvamService.speechToText).toHaveBeenCalledWith(
      expect.any(Buffer),
      'en'
    );
    expect(res.body.transcript).toBe('sometimes');
    expect(res.body.tier).toBe(1);
    expect(res.body.score).toBe(2);
  });
});
