/**
 * src/services/orchestrator.service.js
 *
 * Orchestrates the 3-tier response classification system for PSS-10 turns.
 *
 * Tier 1 — Rule-based score match      (most turns, ₹0 LLM cost)
 * Tier 2 — Rule-based retry prompt     (fallback, ₹0 LLM cost)
 * Tier 3 — Sarvam-M LLM clarification (rare edge cases)
 *
 * Architecture decision: Sarvam-M is NEVER used for score extraction,
 * only for generating clarification text.
 */

const {
  mapTranscriptToScore,
  isClarificationRequest,
  getRandomAck,
} = require('./scoring.service');
const { chat } = require('./sarvam-chat.service');

// ─── Retry prompts ────────────────────────────────────────────────────────────
const RETRY_PROMPTS = {
  en: [
    "I didn't quite catch that. Could you please say your answer again?",
    "Sorry, I couldn't hear that clearly. Please try again.",
  ],
  hi: [
    'Mujhe samajh nahi aaya. Kya aap phir se bol sakte hain?',
    'Kripya dobara bolein.',
  ],
};

/**
 * Classifies a single assessment turn and returns the appropriate response.
 *
 * Decision order (checked in sequence):
 *   1. Clarification detected → Tier 3 immediately (regardless of retryCount)
 *   2. Score matched → Tier 1
 *   3. No score, retryCount < 2 → Tier 2
 *   4. No score, retryCount >= 2 → Tier 3
 *
 * @param {Object} params
 * @param {string} params.transcript   - STT output text
 * @param {string} params.language     - 'en' | 'hi'
 * @param {Object} params.question     - Question record from DB { textEn, textHi, isReversed }
 * @param {number} params.retryCount   - Number of retries already attempted for this question
 * @returns {Promise<{ tier: number, score: number|null, responseText: string, isScored: boolean }>}
 */
async function classifyTurn({ transcript, language, question, retryCount }) {
  const isClarification = isClarificationRequest(transcript, language);

  // Tier 3 path A: user is asking for clarification
  if (isClarification) {
    const systemPrompt = buildClarificationPrompt(question, language);
    const llmResponse = await chat(systemPrompt, transcript);
    return { tier: 3, score: null, responseText: llmResponse, isScored: false };
  }

  const rawScore = mapTranscriptToScore(transcript, language);

  // Tier 1: clean score match
  if (rawScore !== null) {
    return {
      tier: 1,
      score: rawScore,
      responseText: getRandomAck(language),
      isScored: true,
    };
  }

  // Tier 2: no match, still have retries left
  if (retryCount < 2) {
    const retryText = RETRY_PROMPTS[language]?.[0] || RETRY_PROMPTS.en[0];
    return { tier: 2, score: null, responseText: retryText, isScored: false };
  }

  // Tier 3 path B: exhausted retries, escalate to LLM
  const systemPrompt = buildClarificationPrompt(question, language);
  const llmResponse = await chat(systemPrompt, transcript);
  return { tier: 3, score: null, responseText: llmResponse, isScored: false };
}

/**
 * Builds a system prompt that instructs Sarvam-M to briefly clarify the question
 * and re-ask it, in the correct language.
 *
 * @param {Object} question - { textEn, textHi }
 * @param {string} language - 'en' | 'hi'
 * @returns {string} System prompt for Sarvam-M
 */
function buildClarificationPrompt(question, language) {
  const questionText = language === 'hi' ? question.textHi : question.textEn;
  const langInstruction =
    language === 'hi'
      ? 'Respond in Hindi (Hinglish is acceptable).'
      : 'Respond in English.';

  return (
    `You are a gentle assistant conducting a stress assessment. ` +
    `The participant seems confused about the following question: "${questionText}". ` +
    `${langInstruction} ` +
    `Briefly clarify what the question means in 1–2 sentences, then re-ask it. ` +
    `Keep your response concise and conversational.`
  );
}

module.exports = { classifyTurn, buildClarificationPrompt };
