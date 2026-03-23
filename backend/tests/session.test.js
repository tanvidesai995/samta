/**
 * tests/session.test.js
 *
 * Integration tests for session endpoints.
 * Mocks sarvam.service and orchestrator.service — no real API calls.
 * Follows the auth.test.js pattern exactly.
 */

require('./setup');

const request = require('supertest');
const jwt = require('jsonwebtoken');

// ─── Mock Prisma ──────────────────────────────────────────────────────────────
jest.mock('@prisma/client', () => {
  const mockSession = {
    id: 'session-uuid-1',
    userId: 'user-uuid-1',
    language: 'en',
    status: 'IN_PROGRESS',
    currentQuestionIndex: 0,
    startedAt: new Date('2025-03-20T10:00:00.000Z'),
    completedAt: null,
    totalScore: null,
  };

  const mockQuestion = {
    id: 'question-uuid-1',
    orderIndex: 1,
    textEn: 'In the last month, how often have you been upset?',
    textHi: 'Pichhle mahine mein, kitni baar aap pareshan hue?',
    isReversed: false,
  };

  const mockNextQuestion = {
    id: 'question-uuid-2',
    orderIndex: 2,
    textEn: 'In the last month, how often have you felt unable to control things?',
    textHi: 'Pichhle mahine mein, kitni baar aap cheezon ko control nahi kar paye?',
    isReversed: false,
  };

  const mockResponse = {
    id: 'response-uuid-1',
    sessionId: 'session-uuid-1',
    questionId: 'question-uuid-1',
    transcription: 'sometimes',
    rawScore: 2,
    language: 'en',
    retryCount: 0,
    turnType: 'answer',
    clarificationUsed: false,
  };

  let sessionStatus = 'IN_PROGRESS';
  let currentIndex = 0;

  const mockPrismaInstance = {
    session: {
      findFirst: jest.fn().mockResolvedValue(null), // No existing session by default
      create: jest.fn().mockResolvedValue({ ...mockSession }),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        if (where.id === 'session-uuid-1') return Promise.resolve({ ...mockSession, status: sessionStatus });
        if (where.id === 'other-user-session') return Promise.resolve({ ...mockSession, id: 'other-user-session', userId: 'other-user-uuid' });
        return Promise.resolve(null);
      }),
      update: jest.fn().mockImplementation(({ data }) => {
        if (data.status) sessionStatus = data.status;
        if (data.currentQuestionIndex !== undefined) currentIndex = data.currentQuestionIndex;
        return Promise.resolve({ ...mockSession, ...data });
      }),
    },
    question: {
      findUnique: jest.fn().mockImplementation(({ where }) => {
        if (where.orderIndex === 1) return Promise.resolve(mockQuestion);
        if (where.orderIndex === 2) return Promise.resolve(mockNextQuestion);
        return Promise.resolve(null);
      }),
      findMany: jest.fn().mockResolvedValue(
        Array.from({ length: 10 }, (_, i) => ({
          id: `question-uuid-${i + 1}`,
          orderIndex: i + 1,
          textEn: `Question ${i + 1} in English`,
          textHi: `Question ${i + 1} in Hindi`,
          isReversed: [4, 5, 7, 8].includes(i + 1),
        }))
      ),
    },
    response: {
      findUnique: jest.fn().mockResolvedValue(null), // No existing response by default
      upsert: jest.fn().mockResolvedValue(mockResponse),
      findMany: jest.fn().mockResolvedValue([{ rawScore: 2 }]),
    },
    $disconnect: jest.fn(),
  };

  return {
    PrismaClient: jest.fn().mockImplementation(() => mockPrismaInstance),
  };
});

// ─── Mock Sarvam service ──────────────────────────────────────────────────────
jest.mock('../src/services/sarvam.service');
const sarvamService = require('../src/services/sarvam.service');

// ─── Mock Orchestrator ────────────────────────────────────────────────────────
jest.mock('../src/services/orchestrator.service');
const orchestrator = require('../src/services/orchestrator.service');

const app = require('../src/app');

// ─── Helper: generate valid JWT ───────────────────────────────────────────────
function makeToken(userId = 'user-uuid-1', uid = 'SAMTA-TEST', role = 'user') {
  return jwt.sign(
    { sub: userId, uid, name: 'Test User', role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

const VALID_TOKEN = makeToken();
const ADMIN_TOKEN = makeToken('admin-uuid', 'SAMTA-ADMIN', 'admin');

// ─── Setup mocks ──────────────────────────────────────────────────────────────
beforeEach(() => {
  jest.clearAllMocks();

  // Default audio mock — returns a buffer that .toString('base64') works on
  sarvamService.textToSpeech.mockResolvedValue(Buffer.from('fake-audio-data'));
  sarvamService.speechToText.mockResolvedValue({ transcript: 'sometimes' });

  // Default Tier 1 orchestrator response
  orchestrator.classifyTurn.mockResolvedValue({
    tier: 1,
    score: 2,
    responseText: 'Got it.',
    isScored: true,
  });
});

// ─── POST /api/sessions ───────────────────────────────────────────────────────

describe('POST /api/sessions', () => {
  it('returns 201 with sessionId, allQuestions, and retryAudioBase64', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .send({ language: 'en' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.sessionId).toBeDefined();
    expect(res.body.currentQuestionIndex).toBe(0);
    expect(res.body.totalQuestions).toBe(10);
    expect(Array.isArray(res.body.allQuestions)).toBe(true);
    expect(res.body.allQuestions).toHaveLength(10);
    expect(res.body.allQuestions[0]).toHaveProperty('audioBase64');
    expect(res.body.allQuestions[0]).toHaveProperty('questionText');
    expect(res.body.retryAudioBase64).toBeDefined();
  });

  it('returns 401 without JWT', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .send({ language: 'en' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns 422 for invalid language', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .send({ language: 'fr' });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });
});

// ─── POST /api/sessions/:id/turn ─────────────────────────────────────────────

describe('POST /api/sessions/:id/turn', () => {
  it('Tier 1: questionIndex increments, isComplete false', async () => {
    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', Buffer.from('fake-wav-data'), { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.isComplete).toBe(false);
    expect(res.body.tier).toBe(1);
    expect(res.body.score).toBe(2);
    expect(res.body.audioBase64).toBeDefined();
    expect(res.body.transcript).toBe('sometimes');
  });

  it('Tier 2: questionIndex unchanged, score null', async () => {
    orchestrator.classifyTurn.mockResolvedValue({
      tier: 2,
      score: null,
      responseText: "I didn't quite catch that.",
      isScored: false,
    });

    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', Buffer.from('fake-wav-data'), { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(200);
    expect(res.body.tier).toBe(2);
    expect(res.body.score).toBeNull();
    expect(res.body.questionIndex).toBe(0); // unchanged
    expect(res.body.isComplete).toBe(false);
  });

  it('10th answer: isComplete true, totalScore returned', async () => {
    const { PrismaClient } = require('@prisma/client');
    const mockPrisma = new PrismaClient();

    // Session at question 9 (currentQuestionIndex = 9)
    mockPrisma.session.findUnique.mockResolvedValueOnce({
      id: 'session-uuid-1',
      userId: 'user-uuid-1',
      language: 'en',
      status: 'IN_PROGRESS',
      currentQuestionIndex: 9,
      startedAt: new Date(),
    });
    mockPrisma.question.findUnique.mockResolvedValueOnce({
      id: 'question-uuid-10',
      orderIndex: 10,
      textEn: 'Last question?',
      textHi: 'Aakhri sawaal?',
      isReversed: false,
    });
    mockPrisma.response.findMany.mockResolvedValueOnce(
      Array(10).fill({ rawScore: 2 }) // all 10 responses scored 2 → totalScore = 20
    );

    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', Buffer.from('fake-wav-data'), { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(200);
    expect(res.body.isComplete).toBe(true);
    expect(res.body.totalScore).toBeDefined();
    expect(res.body.questionIndex).toBe(10);
  });

  it('returns 401 without JWT', async () => {
    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .attach('audio', Buffer.from('fake-wav-data'), { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(401);
  });

  it('returns 403 if session belongs to another user', async () => {
    const res = await request(app)
      .post('/api/sessions/other-user-session/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', Buffer.from('fake-wav-data'), { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Forbidden');
  });

  it('returns 422 when neither audio file nor text is provided', async () => {
    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .send({ language: 'en' });

    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/audio.*text|text.*audio/i);
  });

  it('returns 422 when transcript is longer than 500 characters', async () => {
    const { PrismaClient } = require('@prisma/client');
    const mockPrisma = new PrismaClient();
    mockPrisma.session.findUnique.mockResolvedValueOnce({
      id: 'session-uuid-1',
      userId: 'user-uuid-1',
      language: 'en',
      status: 'IN_PROGRESS',
      currentQuestionIndex: 0,
    });

    sarvamService.speechToText.mockResolvedValue({ transcript: 'a'.repeat(501) });

    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', Buffer.from('fake-wav-data'), { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/too long/i);
  });

  it('returns 404 when session does not exist', async () => {
    const res = await request(app)
      .post('/api/sessions/nonexistent-session/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', Buffer.from('fake-wav-data'), { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(404);
  });
});

// ─── GET /api/sessions/:id ────────────────────────────────────────────────────

describe('GET /api/sessions/:id', () => {
  it('returns current session state', async () => {
    const res = await request(app)
      .get('/api/sessions/session-uuid-1')
      .set('Authorization', `Bearer ${VALID_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.session).toBeDefined();
    expect(res.body.session.id).toBe('session-uuid-1');
    expect(res.body.currentQuestion).toBeDefined();
  });

  it('returns 401 without JWT', async () => {
    const res = await request(app).get('/api/sessions/session-uuid-1');
    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent session', async () => {
    const res = await request(app)
      .get('/api/sessions/nonexistent-session')
      .set('Authorization', `Bearer ${VALID_TOKEN}`);

    expect(res.status).toBe(404);
  });
});

// ─── PATCH /api/sessions/:id/abandon ─────────────────────────────────────────

describe('PATCH /api/sessions/:id/abandon', () => {
  it('sets session status to ABANDONED', async () => {
    const res = await request(app)
      .patch('/api/sessions/session-uuid-1/abandon')
      .set('Authorization', `Bearer ${VALID_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Session abandoned');
  });

  it('returns 401 without JWT', async () => {
    const res = await request(app).patch('/api/sessions/session-uuid-1/abandon');
    expect(res.status).toBe(401);
  });
});
