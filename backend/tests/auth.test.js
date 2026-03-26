/**
 * tests/auth.test.js
 *
 * Integration tests for authentication endpoints.
 * Uses Supertest to send HTTP requests against the Express app.
 *
 * The Prisma client is mocked so tests run without a real database.
 * This keeps the test suite fast and environment-independent.
 *
 * Test coverage:
 *   - POST /api/auth/register
 *   - POST /api/auth/login
 *   - GET  /api/auth/me
 *   - Input validation
 *   - JWT issuance and verification
 */

require('./setup');

const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// ─── Mock Prisma ──────────────────────────────────────────────────────────────
// We mock @prisma/client to avoid needing a real DB in tests.
jest.mock('@prisma/client', () => {
  const bcrypt = require('bcryptjs');
  const mockUser = {
    id: 'test-uuid-1234',
    uid: 'SAMTA-TEST',
    name: 'Test User',
    passwordHash: bcrypt.hashSync('password123', 12),
    createdAt: new Date('2024-01-01'),
    role: 'user',
  };

  return {
    PrismaClient: jest.fn().mockImplementation(() => ({
      user: {
        create: jest.fn().mockResolvedValue({
          id: mockUser.id,
          uid: mockUser.uid,
          name: mockUser.name,
          role: mockUser.role,
          createdAt: mockUser.createdAt,
        }),
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.uid === 'SAMTA-TEST') {
            return Promise.resolve(mockUser);
          }
          return Promise.resolve(null);
        }),
      },
      $disconnect: jest.fn(),
    })),
  };
});

// No beforeAll needed — user hash is set statically during mock initialization

const app = require('../src/app');

// ─── Register ─────────────────────────────────────────────────────────────────

describe('POST /api/auth/register', () => {
  it('should register a new user and return uid + token', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      password: 'password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.uid).toBeDefined();
    expect(res.body.uid).toMatch(/^SAMTA-[A-Z0-9]{4}$/);
    expect(res.body.token).toBeDefined();
    expect(res.body.name).toBe('Test User');
  });

  it('register returns full safe user payload including role', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      password: 'password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        uid: expect.stringMatching(/^SAMTA-[A-Z0-9]{4}$/),
        name: 'Test User',
        role: 'user',
      })
    );
  });

  it('should reject registration with missing name', async () => {
    const res = await request(app).post('/api/auth/register').send({
      password: 'password123',
    });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.errors).toBeDefined();
  });

  it('should reject registration with password shorter than 6 characters', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      password: 'abc',
    });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  it('should reject registration with name shorter than 2 characters', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      password: 'password123',
    });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });
});

// ─── Login ────────────────────────────────────────────────────────────────────

describe('POST /api/auth/login', () => {
  it('should login successfully with valid UID and password', async () => {
    const res = await request(app).post('/api/auth/login').send({
      uid: 'SAMTA-TEST',
      password: 'password123',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(res.body.uid).toBe('SAMTA-TEST');
    expect(res.body.name).toBe('Test User');
  });

  it('login returns full safe user payload including role', async () => {
    const res = await request(app).post('/api/auth/login').send({
      uid: 'SAMTA-TEST',
      password: 'password123',
    });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        uid: 'SAMTA-TEST',
        name: 'Test User',
        role: 'user',
      })
    );
  });

  it('should return 401 for non-existent UID', async () => {
    const res = await request(app).post('/api/auth/login').send({
      uid: 'SAMTA-FAKE',
      password: 'password123',
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('should return 401 for wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({
      uid: 'SAMTA-TEST',
      password: 'wrongpassword',
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('should reject login with invalid UID format', async () => {
    const res = await request(app).post('/api/auth/login').send({
      uid: 'invalid-uid',
      password: 'password123',
    });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  it('should reject login with missing fields', async () => {
    const res = await request(app).post('/api/auth/login').send({});

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });
});

// ─── Me (protected route) ─────────────────────────────────────────────────────

describe('GET /api/auth/me', () => {
  let validToken;

  beforeAll(() => {
    // Issue a real JWT for use in these tests
    validToken = jwt.sign(
      { sub: 'test-uuid-1234', uid: 'SAMTA-TEST', name: 'Test User' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
  });

  it('should return user profile with valid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${validToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.uid).toBe('SAMTA-TEST');
  });

  it('should return 401 without token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('should return 401 with malformed token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer this.is.invalid');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('should return 401 with expired token', async () => {
    const expiredToken = jwt.sign(
      { sub: 'test-uuid-1234', uid: 'SAMTA-TEST', name: 'Test User' },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' } // Already expired
    );

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body.message).toContain('expired');
  });
});

// ─── Health check ─────────────────────────────────────────────────────────────

describe('GET /api/health', () => {
  it('should return 200 with status ok', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
