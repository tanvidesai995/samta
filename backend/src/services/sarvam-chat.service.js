/**
 * src/services/sarvam-chat.service.js
 *
 * Thin wrapper around the Sarvam-M chat completions REST endpoint.
 * Used only for Tier 3 clarification responses — invoked rarely.
 *
 * Uses native fetch (Node 18+). Returns trimmed assistant message content.
 */

const config = require('../config');

/**
 * Sends a chat completion request to Sarvam-M.
 *
 * @param {string} systemPrompt - System message (context/instructions for the model)
 * @param {string} userMessage - User message to respond to
 * @returns {Promise<string>} Model response text (trimmed)
 * @throws {Error} If the API call fails
 */
async function chat(systemPrompt, userMessage) {
  const response = await fetch(config.sarvam.chat.chatRestUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': config.sarvam.chat.chatApiKey,
    },
    body: JSON.stringify({
      model: config.sarvam.chat.chatModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      max_tokens: 120,
    }),
  });

  if (!response.ok) {
    throw new Error(`Sarvam-M error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}

module.exports = { chat };
