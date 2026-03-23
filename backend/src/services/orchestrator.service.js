/**
 * src/services/orchestrator.service.js
 *
 * Orchestrates the 2-tier response classification system for PSS-10 turns.
 *
 * Tier 1 — Rule-based score match      (most turns, ₹0 LLM cost)
 * Tier 2 — Rule-based retry prompt     (fallback, guides user to say a number)
 * Tier 3 — Static scale reminder + re-ask (after 4 retries, no LLM)
 *
 * LLM removed entirely — users are guided to answer 0–4 via UI and audio.
 */

const {
  mapTranscriptToScore,
  getRandomAckKey,
  getRandomRetryKey,
} = require('./scoring.service');

/**
 * Classifies a single assessment turn and returns the appropriate audio keys.
 *
 * Decision order (checked in sequence):
 *   1. Score matched → Tier 1 (ack key)
 *   2. No match, retryCount < 4 → Tier 2 (random retry key)
 *   3. No match, retryCount >= 4 → Tier 3 (scale_reminder key)
 *
 * @param {Object} params
 * @param {string} params.transcript   - STT output text (or typed text)
 * @param {string} params.language     - 'en' | 'hi'
 * @param {Object} params.question     - Question record from DB { textEn, textHi, isReversed }
 * @param {number} params.retryCount   - Number of retries already attempted for this question
 * @returns {{ tier: number, score: number|null, audioKey: string, isScored: boolean }}
 */
function classifyTurn({ transcript, language, question, retryCount }) {
  // Tier 1: clean score match
  const rawScore = mapTranscriptToScore(transcript, language);
  if (rawScore !== null) {
    return {
      tier: 1,
      score: rawScore,
      audioKey: getRandomAckKey(language),
      isScored: true,
    };
  }

  // Tier 2: no match, retry with number guidance
  if (retryCount < 4) {
    return { tier: 2, score: null, audioKey: getRandomRetryKey(), isScored: false };
  }

  // Tier 3: exhausted retries — full scale reminder
  return { tier: 3, score: null, audioKey: 'scale_reminder', isScored: false };
}

module.exports = { classifyTurn };
