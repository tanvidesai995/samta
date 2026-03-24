/**
 * src/services/scoring.service.js
 *
 * Rule-based scoring for PSS-10 responses.
 * Provides keyword lookup, reverse-scoring, clarification detection,
 * and random acknowledgement selection.
 *
 * No external API calls — all logic is deterministic and free.
 */

// ─── Score maps ───────────────────────────────────────────────────────────────
// Maps frequency keywords to PSS-10 scores (0 = never, 4 = very often).
// Checked via substring match (lowercased), so partial matches work.

const SCORE_MAP = {
  en: {
    0: ['never', 'not at all', 'zero', 'no', 'none', '0'],
    1: ['almost never', 'rarely', 'seldom', 'hardly ever', 'one', '1'],
    2: ['sometimes', 'occasionally', 'at times', 'now and then', 'two', '2'],
    3: ['fairly often', 'often', 'frequently', 'quite often', 'three', 'free', '3'],
    4: ['very often', 'always', 'constantly', 'all the time', 'four', '4'],
  },
  hi: {
    0: ['kabhi nahi', 'bilkul nahi', 'nahi', 'zero', 'shunya', '0'],
    1: ['bahut kam', 'shayad hi kabhi', 'ek', 'ek baar', '1'],
    2: ['kabhi kabhi', 'thoda', 'kuch baar', 'do', '2'],
    3: ['aksar', 'baar baar', 'kaafi baar', 'teen', '3'],
    4: ['bahut aksar', 'hamesha', 'lagatar', 'roz', 'char', '4'],
  },
};

// ─── Acknowledgement pool ─────────────────────────────────────────────────────
const ACK_POOL = {
  en: ['Got it.', 'I see.', 'Thank you.', 'Understood.', 'Alright.', 'Okay.'],
  hi: ['Theek hai.', 'Samajh gaya.', 'Dhanyawad.', 'Achha.', 'Bilkul.'],
};

// ─── Clarification keywords ───────────────────────────────────────────────────
const CLARIFICATION_KEYWORDS = {
  en: ['what', 'mean', 'explain', 'understand', 'clarify', 'repeat', 'again', 'sorry', 'pardon'],
  hi: ['kya', 'matlab', 'samjhao', 'samajh', 'dobara', 'phir', 'maafi'],
};

function normalizeText(value) {
  if (typeof value === 'string') return value.trim().toLowerCase();
  if (value === null || value === undefined) return '';
  return String(value).trim().toLowerCase();
}

/**
 * Maps a transcript to a PSS-10 score (0–4) using word-boundary regex matching.
 * Returns null if no keyword matches.
 *
 * Longer/more specific phrases are checked at higher score levels first to avoid
 * false positives (e.g. "almost never" matching "never" at score 0 instead of 1).
 *
 * @param {string} transcript - Raw STT text
 * @param {string} language - 'en' | 'hi'
 * @returns {number|null} Score 0–4 or null
 */
function mapTranscriptToScore(transcript, language) {
  if (!SCORE_MAP[language]) return null;
  const lower = normalizeText(transcript);
  if (!lower) return null;

  for (let score = 4; score >= 0; score--) {
    const keywords = SCORE_MAP[language][score] || [];
    for (const keyword of keywords) {
      // Use regex with \b for word boundaries to prevent 'know' matching 'no'
      // Replace spaces in keywords with \s+ to handle varying whitespace
      const regexStr = '\\b' + keyword.replace(/\s+/g, '\\s+') + '\\b';
      const regex = new RegExp(regexStr, 'i');
      if (regex.test(lower)) {
        return score;
      }
    }
  }
  return null;
}

/**
 * Applies reverse scoring for PSS-10 items 4, 5, 7, 8.
 *
 * @param {number} score - Raw score 0–4
 * @returns {number} Reversed score 0–4
 */
function applyReverseScore(score) {
  return 4 - score;
}

/**
 * Detects if the transcript is a clarification request.
 *
 * @param {string} transcript - Raw STT text
 * @param {string} language - 'en' | 'hi'
 * @returns {boolean}
 */
function isClarificationRequest(transcript, language) {
  if (!CLARIFICATION_KEYWORDS[language]) return false;
  const lower = normalizeText(transcript);
  if (!lower) return false;
  return CLARIFICATION_KEYWORDS[language].some((kw) => lower.includes(kw));
}

// Number of pre-recorded ack files per language (must match generate-audio.js)
const ACK_COUNTS = { en: 6, hi: 5 };
// Number of pre-recorded retry files (same for both languages)
const RETRY_COUNT = 3;

/**
 * Returns a random acknowledgement audio file key, e.g. "ack_3".
 *
 * @param {string} language - 'en' | 'hi'
 * @returns {string}
 */
function getRandomAckKey(language) {
  const count = ACK_COUNTS[language] || ACK_COUNTS.en;
  return `ack_${Math.floor(Math.random() * count) + 1}`;
}

/**
 * Returns a random retry prompt audio file key, e.g. "retry_2".
 * Same pool for both languages.
 *
 * @returns {string}
 */
function getRandomRetryKey() {
  return `retry_${Math.floor(Math.random() * RETRY_COUNT) + 1}`;
}

module.exports = {
  mapTranscriptToScore,
  applyReverseScore,
  isClarificationRequest,
  getRandomAckKey,
  getRandomRetryKey,
  SCORE_MAP,
  ACK_POOL,
  ACK_COUNTS,
  RETRY_COUNT,
  CLARIFICATION_KEYWORDS,
};
