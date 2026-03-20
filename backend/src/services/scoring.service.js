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
    0: ['never', 'not at all', 'zero', 'no', 'none'],
    1: ['almost never', 'rarely', 'seldom', 'hardly ever'],
    2: ['sometimes', 'occasionally', 'at times', 'now and then'],
    3: ['fairly often', 'often', 'frequently', 'quite often'],
    4: ['very often', 'always', 'constantly', 'all the time'],
  },
  hi: {
    0: ['kabhi nahi', 'bilkul nahi', 'nahi', 'zero'],
    1: ['bahut kam', 'shayad hi kabhi', 'ek baar'],
    2: ['kabhi kabhi', 'thoda', 'kuch baar'],
    3: ['aksar', 'baar baar', 'kaafi baar'],
    4: ['bahut aksar', 'hamesha', 'lagatar', 'roz'],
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
  if (!transcript || !SCORE_MAP[language]) return null;
  const lower = transcript.toLowerCase();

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
  if (!transcript || !CLARIFICATION_KEYWORDS[language]) return false;
  const lower = transcript.toLowerCase();
  return CLARIFICATION_KEYWORDS[language].some((kw) => lower.includes(kw));
}

/**
 * Returns a random acknowledgement string from the pool.
 *
 * @param {string} language - 'en' | 'hi'
 * @returns {string}
 */
function getRandomAck(language) {
  const pool = ACK_POOL[language] || ACK_POOL.en;
  return pool[Math.floor(Math.random() * pool.length)];
}

module.exports = {
  mapTranscriptToScore,
  applyReverseScore,
  isClarificationRequest,
  getRandomAck,
  SCORE_MAP,
  ACK_POOL,
  CLARIFICATION_KEYWORDS,
};
