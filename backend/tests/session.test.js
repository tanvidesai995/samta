/**
 * tests/session.test.js
 *
 * Integration tests for session endpoints.
 * Mocks sarvam.service (STT only) and orchestrator.service — no real API calls.
 * TTS is no longer called at runtime; all audio comes from pre-recorded static files.
 */

require('./setup');

const request = require('supertest');
const jwt = require('jsonwebtoken');

let mockSessionStatus = 'IN_PROGRESS';
let mockCurrentIndex = 0;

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

  const mockPrismaInstance = {
    session: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ ...mockSession }),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        if (where.id === 'session-uuid-1') return Promise.resolve({ ...mockSession, status: mockSessionStatus });
        if (where.id === 'other-user-session') return Promise.resolve({ ...mockSession, id: 'other-user-session', userId: 'other-user-uuid' });
        return Promise.resolve(null);
      }),
      update: jest.fn().mockImplementation(({ data }) => {
        if (data.status) mockSessionStatus = data.status;
        if (data.currentQuestionIndex !== undefined) mockCurrentIndex = data.currentQuestionIndex;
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
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockResolvedValue(mockResponse),
      findMany: jest.fn().mockResolvedValue([{ rawScore: 2 }]),
    },
    $disconnect: jest.fn(),
  };

  return {
    PrismaClient: jest.fn().mockImplementation(() => mockPrismaInstance),
  };
});

// ─── Mock Sarvam service (STT only — TTS is no longer used at runtime) ────────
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
<<<<<<< HEAD
const VALID_WAV_BUFFER = Buffer.from('RIFFxxxxWAVE', 'ascii');
=======
const VALID_WAV_BUFFER = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.alloc(4),
  Buffer.from('WAVE', 'ascii'),
  Buffer.from('fmt ', 'ascii'),
  Buffer.alloc(20),
]);
>>>>>>> review-findings-remediation

// ─── Setup mocks ──────────────────────────────────────────────────────────────
beforeEach(() => {
  mockSessionStatus = 'IN_PROGRESS';
  mockCurrentIndex = 0;
  jest.clearAllMocks();

  // STT mock — classifyTurn reads the transcript to score
  sarvamService.speechToText.mockResolvedValue({ transcript: 'sometimes' });

  // Default Tier 1 orchestrator response (synchronous — classifyTurn is not async)
  orchestrator.classifyTurn.mockReturnValue({
    tier: 1,
    score: 2,
    audioKey: 'ack_1',
    isScored: true,
  });
});

// ─── POST /api/sessions ───────────────────────────────────────────────────────

describe('POST /api/sessions', () => {
  it('returns 201 with sessionId, allQuestions (text only — no audioBase64)', async () => {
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
    expect(res.body.allQuestions[0]).toHaveProperty('questionText');
    expect(res.body.allQuestions[0]).toHaveProperty('questionIndex');
    // TTS is pre-recorded — no base64 audio in response
    expect(res.body.allQuestions[0]).not.toHaveProperty('audioBase64');
    expect(res.body).not.toHaveProperty('retryAudioBase64');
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
  it('Tier 1: returns audioSequence with ack + next question key', async () => {
    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', VALID_WAV_BUFFER, { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.isComplete).toBe(false);
    expect(res.body.tier).toBe(1);
    expect(res.body.score).toBe(2);
    expect(res.body.transcript).toBe('sometimes');
    // audioSequence: [ackKey, nextQuestionKey]
    expect(Array.isArray(res.body.audioSequence)).toBe(true);
    expect(res.body.audioSequence[0]).toMatch(/^ack_[1-6]$/);
    expect(res.body.audioSequence[1]).toBe('question_2');
    expect(res.body).not.toHaveProperty('audioBase64');
  });

  it('Tier 2: questionIndex unchanged, audioSequence has retry key + same question', async () => {
    orchestrator.classifyTurn.mockReturnValue({
      tier: 2,
      score: null,
      audioKey: 'retry_2',
      isScored: false,
    });

    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', VALID_WAV_BUFFER, { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(200);
    expect(res.body.tier).toBe(2);
    expect(res.body.score).toBeNull();
    expect(res.body.questionIndex).toBe(0); // unchanged
    expect(res.body.isComplete).toBe(false);
    expect(res.body.audioSequence[0]).toMatch(/^retry_[1-3]$/);
    expect(res.body.audioSequence[1]).toBe('question_1'); // re-ask same question
  });

  it('Tier 3: audioSequence has scale_reminder + same question', async () => {
    orchestrator.classifyTurn.mockReturnValue({
      tier: 3,
      score: null,
      audioKey: 'scale_reminder',
      isScored: false,
    });

    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', VALID_WAV_BUFFER, { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(200);
    expect(res.body.tier).toBe(3);
    expect(res.body.audioSequence).toEqual(['scale_reminder', 'question_1']);
  });

  it('10th answer: isComplete true, totalScore returned, audioSequence has ack only', async () => {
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
      .attach('audio', VALID_WAV_BUFFER, { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(200);
    expect(res.body.isComplete).toBe(true);
    expect(res.body.totalScore).toBe(20);
    expect(res.body.questionIndex).toBe(10);
    // Completion: only ack in audioSequence (complete.wav plays on CompletePage)
    expect(res.body.audioSequence).toHaveLength(1);
    expect(res.body.audioSequence[0]).toMatch(/^ack_[1-6]$/);
  });

  it('reverse scoring: Q4 (isReversed=true) stores 4 - rawScore in DB', async () => {
    const { PrismaClient } = require('@prisma/client');
    const mockPrisma = new PrismaClient();

    // Session at Q4 (currentQuestionIndex = 3, orderIndex = 4, isReversed = true)
    mockPrisma.session.findUnique.mockResolvedValueOnce({
      id: 'session-uuid-1',
      userId: 'user-uuid-1',
      language: 'en',
      status: 'IN_PROGRESS',
      currentQuestionIndex: 3,
    });
    mockPrisma.question.findUnique.mockResolvedValueOnce({
      id: 'question-uuid-4',
      orderIndex: 4,
      textEn: 'Q4 reversed',
      textHi: 'Q4 reversed hi',
      isReversed: true,
    });

    // Orchestrator returns rawScore = 0 (user said "never")
    orchestrator.classifyTurn.mockReturnValue({
      tier: 1,
      score: 0,
      audioKey: 'ack_1',
      isScored: true,
    });

    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .field('text', 'never')
      .field('language', 'en');

    expect(res.status).toBe(200);
    // With isReversed=true and rawScore=0: finalScore = 4 - 0 = 4
    expect(res.body.score).toBe(4);

    // Verify the DB upsert was called with rawScore: 4 (not 0)
    const upsertCall = mockPrisma.response.upsert.mock.calls[0][0];
    expect(upsertCall.update.rawScore).toBe(4);
    expect(upsertCall.create.rawScore).toBe(4);
  });

  it('returns 401 without JWT', async () => {
    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .attach('audio', VALID_WAV_BUFFER, { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(401);
  });

  it('rejects mislabeled non-wav uploads on session turn', async () => {
    const { PrismaClient } = require('@prisma/client');
    const mockPrisma = new PrismaClient();
    mockPrisma.session.findUnique.mockResolvedValueOnce({
      id: 'session-uuid-1',
      userId: 'user-uuid-1',
      language: 'en',
      status: 'IN_PROGRESS',
      currentQuestionIndex: 0,
    });

    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', Buffer.from('not-a-real-wav'), {
        filename: 'response.wav',
        contentType: 'audio/wav',
      })
      .field('language', 'en');

    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/wav/i);
  });

  it('returns 403 if session belongs to another user', async () => {
    const res = await request(app)
      .post('/api/sessions/other-user-session/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', VALID_WAV_BUFFER, { filename: 'response.wav', contentType: 'audio/wav' })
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
      .attach('audio', VALID_WAV_BUFFER, { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/too long/i);
  });

  it('returns 404 when session does not exist', async () => {
    const res = await request(app)
      .post('/api/sessions/nonexistent-session/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', VALID_WAV_BUFFER, { filename: 'response.wav', contentType: 'audio/wav' })
      .field('language', 'en');

    expect(res.status).toBe(404);
  });

  it('rejects mislabeled non-wav uploads on session turn', async () => {
    const res = await request(app)
      .post('/api/sessions/session-uuid-1/turn')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .attach('audio', Buffer.from('not-a-real-wav'), {
        filename: 'response.wav',
        contentType: 'audio/wav',
      })
      .field('language', 'en');

    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/wav/i);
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
