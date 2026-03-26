/**
 * src/services/auth.service.js
 *
 * Business logic for authentication.
 * Handles user registration (with UID generation and password hashing)
 * and login (with credential verification and JWT issuance).
 *
 * Passwords are hashed using bcrypt with a cost factor of 12.
 * JWTs are signed with the secret from config and include the user's
 * id, uid, and name as payload claims.
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { generateUniqueUID } = require('../utils/uid.generator');
const config = require('../config');

const prisma = new PrismaClient();

// bcrypt cost factor — 12 is a good balance of security and performance
const BCRYPT_ROUNDS = 12;

/**
 * Registers a new user.
 *
 * Steps:
 *   1. Hash the password with bcrypt
 *   2. Generate a unique UID (SAMTA-XXXX format)
 *   3. Create the user record in the database
 *   4. Return the created user (without password hash) + JWT
 *
 * @param {Object} params
 * @param {string} params.name - Full name of the participant
 * @param {string} params.password - Plaintext password (min 6 chars — validated in controller)
 * @returns {Promise<{ user: Object, token: string }>}
 * @throws {Error} If user creation fails
 */
async function register({ name, password }) {
  // Hash password — never store plaintext
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  // Generate a unique UID with DB collision check
  const uid = await generateUniqueUID(prisma);

  // Persist the new user
  const user = await prisma.user.create({
    data: {
      uid,
      name,
      passwordHash,
    },
    select: {
      id: true,
      uid: true,
      name: true,
      role: true,
      createdAt: true,
      // passwordHash intentionally excluded from return value
    },
  });

  const safeUser = toSafeUser(user);

  // Issue JWT for immediate login after registration
  const token = signToken(safeUser);

  return { user: safeUser, token };
}

/**
 * Authenticates an existing user by UID and password.
 *
 * @param {Object} params
 * @param {string} params.uid - The user's SAMTA-XXXX identifier
 * @param {string} params.password - Plaintext password to verify
 * @returns {Promise<{ user: Object, token: string }>}
 * @throws {Error} With message 'INVALID_CREDENTIALS' if uid or password is wrong
 */
async function login({ uid, password }) {
  const normalizedUid = typeof uid === 'string' ? uid.trim().toUpperCase() : '';

  // Find user by UID — case-insensitive to be forgiving of input
  const user = await prisma.user.findUnique({
    where: { uid: normalizedUid },
  });

  // Use constant-time comparison to prevent timing attacks.
  // If user doesn't exist, we still run bcrypt.compare on a dummy hash
  // so the response time doesn't leak whether the UID exists.
  const DUMMY_HASH = '$2a$12$invalidhashfortimingprotectiononly000000000000000000';
  const hashToCompare = user ? user.passwordHash : DUMMY_HASH;

  const isPasswordValid = await bcrypt.compare(password, hashToCompare);

  if (!user || !isPasswordValid) {
    // Generic error message — don't reveal whether UID or password was wrong
    const error = new Error('Invalid UID or password');
    error.code = 'INVALID_CREDENTIALS';
    throw error;
  }

  const safeUser = toSafeUser(user);

  const token = signToken(safeUser);

  return { user: safeUser, token };
}

function toSafeUser(user) {
  return {
    id: user.id,
    uid: user.uid,
    name: user.name,
    role: user.role,
  };
}

/**
 * Signs a JWT for a given user payload.
 *
 * @param {Object} user - User object (id, uid, name)
 * @returns {string} Signed JWT string
 */
function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,    // Standard JWT subject claim
      uid: user.uid,
      name: user.name,
      role: user.role, // Role required by requireAdmin middleware
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

module.exports = { register, login };
