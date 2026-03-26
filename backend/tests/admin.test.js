/**
 * tests/admin.test.js
 *
 * Integration tests for admin endpoints.
 * Follows the auth.test.js pattern — mocks Prisma, uses real JWTs.
 */

require('./setup');

const request = require('supertest');
const jwt = require('jsonwebtoken');

// ─── Mock Prisma ──────────────────────────────────────────────────────────────
jest.mock('@prisma/client', () => {
  const mockSession = {
    id: 'session-uuid-admin-1',
    userId: 'user-uuid-1',
    language: 'en',
    status: 'COMPLETED',
    totalScore: 18,
    startedAt: new Date('2025-03-20T10:00:00.000Z'),
    completedAt: new Date('2025-03-20T10:08:00.000Z'),
    user: { uid: 'SAMTA-4F2X' },
    responses: [
      {
        id: 'r-1',
        sessionId: 'session-uuid-admin-1',
        questionId: 'q-1',
        transcription: 'sometimes',
        rawScore: 2,
        turnType: 'answer',
        retryCount: 0,
        language: 'en',
        question: { orderIndex: 1, textEn: 'In the last month, how often...' },
      },
    ],
  };

  const mockPrisma = {
    session: {
      findMany: jest.fn().mockResolvedValue([mockSession]),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        if (where.id === 'session-uuid-admin-1') return Promise.resolve(mockSession);
        return Promise.resolve(null);
      }),
      count: jest.fn().mockResolvedValue(1),
    },
    user: {
      findUnique: jest.fn().mockImplementation(({ where }) => {
        if (where.id === 'admin-uuid') {
          return Promise.resolve({
            id: 'admin-uuid',
            role: 'admin',
          });
        }

        return Promise.resolve({
          id: where.id,
          role: 'user',
        });
      }),
    },
    $disconnect: jest.fn(),
  };

  return {
    PrismaClient: jest.fn().mockImplementation(() => mockPrisma),
  };
});

const app = require('../src/app');

// ─── Helper: generate JWTs ────────────────────────────────────────────────────
function makeToken(role = 'user', userId = 'user-uuid-1') {
  return jwt.sign(
    { sub: userId, uid: 'SAMTA-TEST', name: 'Test', role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

const USER_TOKEN = makeToken('user');
const ADMIN_TOKEN = makeToken('admin', 'admin-uuid');

// ─── GET /api/admin/sessions ──────────────────────────────────────────────────

describe('GET /api/admin/sessions', () => {
  it('returns 401 without a JWT', async () => {
    const res = await request(app).get('/api/admin/sessions');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns 403 with a non-admin user JWT', async () => {
    const res = await request(app)
      .get('/api/admin/sessions')
      .set('Authorization', `Bearer ${USER_TOKEN}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Admin access required');
  });

  it('returns 403 when token says admin but database role is user', async () => {
    const { PrismaClient } = require('@prisma/client');
    const mockPrisma = new PrismaClient();
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'admin-uuid',
      role: 'user',
    });

    const res = await request(app)
      .get('/api/admin/sessions')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(403);
  });

  it('returns 403 when token user no longer exists', async () => {
    const { PrismaClient } = require('@prisma/client');
    const mockPrisma = new PrismaClient();
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);

    const res = await request(app)
      .get('/api/admin/sessions')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(403);
  });

  it('returns 500 when live admin lookup fails', async () => {
    const { PrismaClient } = require('@prisma/client');
    const mockPrisma = new PrismaClient();
    mockPrisma.user.findUnique.mockRejectedValueOnce(new Error('database unavailable'));

    const res = await request(app)
      .get('/api/admin/sessions')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });

  it('returns 200 with session list for admin JWT', async () => {
    const res = await request(app)
      .get('/api/admin/sessions')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.sessions)).toBe(true);
    expect(res.body.pagination).toBeDefined();
    expect(res.body.pagination.total).toBeDefined();
  });


  it('caps oversized limit values to 100', async () => {
    const res = await request(app)
      .get('/api/admin/sessions?page=1&limit=9999')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.pagination.limit).toBe(100);
  });

  it('session list entries contain uid but not name', async () => {
    const res = await request(app)
      .get('/api/admin/sessions')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    const session = res.body.sessions[0];
    expect(session.uid).toBeDefined();
    expect(session.name).toBeUndefined(); // enforced by API contract
  });
});

// ─── GET /api/admin/sessions/:id ─────────────────────────────────────────────

describe('GET /api/admin/sessions/:id', () => {
  it('returns 401 without JWT', async () => {
    const res = await request(app).get('/api/admin/sessions/session-uuid-admin-1');
    expect(res.status).toBe(401);
  });

  it('returns 403 for non-admin', async () => {
    const res = await request(app)
      .get('/api/admin/sessions/session-uuid-admin-1')
      .set('Authorization', `Bearer ${USER_TOKEN}`);
    expect(res.status).toBe(403);
  });

  it('returns session detail with responses array for admin', async () => {
    const res = await request(app)
      .get('/api/admin/sessions/session-uuid-admin-1')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.session).toBeDefined();
    expect(Array.isArray(res.body.responses)).toBe(true);
  });

  it('session detail has uid but not name', async () => {
    const res = await request(app)
      .get('/api/admin/sessions/session-uuid-admin-1')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.body.session.uid).toBe('SAMTA-4F2X');
    expect(res.body.session.name).toBeUndefined();
  });

  it('returns 404 for non-existent session', async () => {
    const res = await request(app)
      .get('/api/admin/sessions/nonexistent')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(404);
  });
});

// ─── GET /api/admin/export ────────────────────────────────────────────────────

describe('GET /api/admin/export', () => {
  it('returns 401 without JWT', async () => {
    const res = await request(app).get('/api/admin/export');
    expect(res.status).toBe(401);
  });

  it('returns 403 for non-admin', async () => {
    const res = await request(app)
      .get('/api/admin/export')
      .set('Authorization', `Bearer ${USER_TOKEN}`);
    expect(res.status).toBe(403);
  });

  it('returns Content-Type text/csv for admin', async () => {
    const res = await request(app)
      .get('/api/admin/export')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
  });

  it('CSV response does not contain "name" column or values', async () => {
    const res = await request(app)
      .get('/api/admin/export')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    // Header row should not mention "name"
    const firstLine = res.text.split('\n')[0];
    expect(firstLine).not.toMatch(/name/i);
    // Response body should not contain user's name
    expect(res.text).not.toContain('Test User');
  });

  it('CSV has correct header columns', async () => {
    const res = await request(app)
      .get('/api/admin/export')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const header = res.text.split('\n')[0].trim();
    expect(header).toBe('uid,language,status,totalScore,startedAt,completedAt');
  });
});
