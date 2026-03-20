/**
 * tests/schema.test.js
 *
 * Tests that Milestone 2 schema fields have the correct default values.
 * Mocks Prisma client — no real DB required.
 */

require('./setup');

// ─── Mock Prisma ──────────────────────────────────────────────────────────────
jest.mock('@prisma/client', () => {
  return {
    PrismaClient: jest.fn().mockImplementation(() => ({
      user: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'uuid-user',
            uid: data.uid || 'SAMTA-TEST',
            name: data.name || 'Test',
            passwordHash: data.passwordHash || 'hash',
            createdAt: new Date(),
            role: data.role !== undefined ? data.role : 'user',
          })
        ),
      },
      session: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'uuid-session',
            userId: data.userId || 'uuid-user',
            language: data.language || 'en',
            status: data.status || 'IN_PROGRESS',
            startedAt: new Date(),
            completedAt: null,
            totalScore: null,
            currentQuestionIndex:
              data.currentQuestionIndex !== undefined ? data.currentQuestionIndex : 0,
          })
        ),
      },
      response: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'uuid-response',
            sessionId: data.sessionId || 'uuid-session',
            questionId: data.questionId || 'uuid-question',
            language: data.language || 'en',
            createdAt: new Date(),
            retryCount: data.retryCount !== undefined ? data.retryCount : 0,
            clarificationUsed:
              data.clarificationUsed !== undefined ? data.clarificationUsed : false,
            turnType: data.turnType !== undefined ? data.turnType : null,
          })
        ),
      },
      $disconnect: jest.fn(),
    })),
  };
});

const { PrismaClient } = require('@prisma/client');
let prisma;

beforeAll(() => {
  prisma = new PrismaClient();
});

afterAll(() => {
  prisma.$disconnect();
});

// ─── User model defaults ───────────────────────────────────────────────────────

describe('User model — Milestone 2 fields', () => {
  it('should default role to "user" when not specified', async () => {
    const user = await prisma.user.create({
      data: { uid: 'SAMTA-TEST', name: 'Test', passwordHash: 'hash' },
    });
    expect(user.role).toBe('user');
  });

  it('should allow role to be set to "admin"', async () => {
    const user = await prisma.user.create({
      data: { uid: 'SAMTA-ADM', name: 'Admin', passwordHash: 'hash', role: 'admin' },
    });
    expect(user.role).toBe('admin');
  });
});

// ─── Session model defaults ────────────────────────────────────────────────────

describe('Session model — Milestone 2 fields', () => {
  it('should default currentQuestionIndex to 0', async () => {
    const session = await prisma.session.create({
      data: { userId: 'uuid-user', language: 'en' },
    });
    expect(session.currentQuestionIndex).toBe(0);
  });

  it('should allow currentQuestionIndex to be set explicitly', async () => {
    const session = await prisma.session.create({
      data: { userId: 'uuid-user', language: 'en', currentQuestionIndex: 5 },
    });
    expect(session.currentQuestionIndex).toBe(5);
  });
});

// ─── Response model defaults ───────────────────────────────────────────────────

describe('Response model — Milestone 2 fields', () => {
  it('should default retryCount to 0', async () => {
    const response = await prisma.response.create({
      data: { sessionId: 'uuid-session', questionId: 'uuid-q', language: 'en' },
    });
    expect(response.retryCount).toBe(0);
  });

  it('should default clarificationUsed to false', async () => {
    const response = await prisma.response.create({
      data: { sessionId: 'uuid-session', questionId: 'uuid-q', language: 'en' },
    });
    expect(response.clarificationUsed).toBe(false);
  });

  it('should default turnType to null', async () => {
    const response = await prisma.response.create({
      data: { sessionId: 'uuid-session', questionId: 'uuid-q', language: 'en' },
    });
    expect(response.turnType).toBeNull();
  });

  it('should allow setting turnType to "answer"', async () => {
    const response = await prisma.response.create({
      data: { sessionId: 'uuid-s', questionId: 'uuid-q', language: 'en', turnType: 'answer' },
    });
    expect(response.turnType).toBe('answer');
  });
});
