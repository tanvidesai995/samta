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
  getRandomAck,
} = require('./scoring.service');

// ─── Retry prompts ────────────────────────────────────────────────────────────
const RETRY_PROMPTS = {
  en: "I didn't catch that. Please say a number from 0 to 4.",
  hi: 'Mujhe samajh nahi aaya. Kripya 0 se 4 tak ka number bolein.',
};

// ─── Scale reminder (used after 4 retries) ───────────────────────────────────
const SCALE_REMINDER = {
  en: 'Please say a number from 0 to 4. 0 means Never, 1 is Almost Never, 2 is Sometimes, 3 is Fairly Often, and 4 means Very Often.',
  hi: 'Kripya 0 se 4 tak ka ek number bolein. 0 ka matlab hai Kabhi Nahi, aur 4 ka matlab hai Hamesha.',
};

/**
 * Classifies a single assessment turn and returns the appropriate response.
 *
 * Decision order (checked in sequence):
 *   1. Score matched → Tier 1
 *   2. No match, retryCount < 4 → Tier 2 (retry prompt)
 *   3. No match, retryCount >= 4 → Tier 3 (scale reminder + re-ask, no LLM)
 *
 * @param {Object} params
 * @param {string} params.transcript   - STT output text (or typed text)
 * @param {string} params.language     - 'en' | 'hi'
 * @param {Object} params.question     - Question record from DB { textEn, textHi, isReversed }
 * @param {number} params.retryCount   - Number of retries already attempted for this question
 * @returns {{ tier: number, score: number|null, responseText: string, isScored: boolean }}
 */
function classifyTurn({ transcript, language, question, retryCount }) {
  // Tier 1: clean score match (number digit, number word, or frequency keyword)
  const rawScore = mapTranscriptToScore(transcript, language);
  if (rawScore !== null) {
    return {
      tier: 1,
      score: rawScore,
      responseText: getRandomAck(language),
      isScored: true,
    };
  }

  // Tier 2: no match, retry with number guidance
  if (retryCount < 4) {
    const retryText = RETRY_PROMPTS[language] || RETRY_PROMPTS.en;
    return { tier: 2, score: null, responseText: retryText, isScored: false };
  }

  // Tier 3: exhausted retries — give full scale reminder and re-ask the question (no LLM)
  const questionText = language === 'hi' ? question.textHi : question.textEn;
  const scaleText = SCALE_REMINDER[language] || SCALE_REMINDER.en;
  return {
    tier: 3,
    score: null,
    responseText: `${scaleText} ${questionText}`,
    isScored: false,
  };
}

module.exports = { classifyTurn, RETRY_PROMPTS, SCALE_REMINDER };
