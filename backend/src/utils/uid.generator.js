/**
 * src/utils/uid.generator.js
 *
 * Generates human-readable UIDs in the format: SAMTA-XXXX
 * where XXXX is 4 random uppercase alphanumeric characters.
 *
 * Example outputs: SAMTA-4F2X, SAMTA-K9QR, SAMTA-B3WT
 *
 * Uniqueness: the calling service is responsible for checking
 * DB uniqueness and retrying if a collision occurs (extremely rare
 * given the 36^4 = ~1.7M possible combinations at this PoC scale).
 */

// Character set: uppercase letters + digits, excluding visually ambiguous chars
// (O/0, I/1) to improve readability when UIDs are shared verbally
const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const UID_LENGTH = 4;
const UID_PREFIX = 'SAMTA-';

/**
 * Generates a single UID string (no DB collision check here).
 * @returns {string} e.g. "SAMTA-4F2X"
 */
function generateUID() {
  let suffix = '';
  for (let i = 0; i < UID_LENGTH; i++) {
    suffix += CHARSET[Math.floor(Math.random() * CHARSET.length)];
  }
  return `${UID_PREFIX}${suffix}`;
}

/**
 * Generates a unique UID by checking against existing UIDs in the database.
 * Retries up to maxAttempts times before throwing an error.
 *
 * @param {Object} prisma - Prisma client instance
 * @param {number} maxAttempts - Maximum retry attempts (default: 10)
 * @returns {Promise<string>} A unique UID not present in the User table
 */
async function generateUniqueUID(prisma, maxAttempts = 10) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const uid = generateUID();

    // Check if UID already exists in the database
    const existing = await prisma.user.findUnique({ where: { uid } });
    if (!existing) {
      return uid;
    }
  }

  // This should be extremely rare at PoC scale
  throw new Error(
    `Failed to generate a unique UID after ${maxAttempts} attempts. ` +
      'Consider expanding the UID character set.'
  );
}

module.exports = { generateUID, generateUniqueUID };
