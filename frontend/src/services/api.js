/**
 * src/services/api.js
 *
 * Centralised API client for all backend communication.
 * Handles auth header injection, JSON parsing, and error normalisation.
 *
 * All functions throw an Error with a human-readable message on failure.
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

/**
 * Core fetch wrapper. Attaches JWT token if present and parses JSON response.
 *
 * @param {string} endpoint - API path e.g. '/auth/login'
 * @param {RequestInit} options - Fetch options
 * @returns {Promise<any>} Parsed JSON response body
 * @throws {Error} On HTTP errors or network failure
 */
async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem('samta_token');

  const headers = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || `HTTP ${response.status}`);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

/**
 * Registers a new participant.
 *
 * @param {Object} params
 * @param {string} params.name
 * @param {string} params.password
 * @returns {Promise<{ success, uid, name, token, message }>}
 */
export async function register({ name, password }) {
  return apiFetch('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, password }),
  });
}

/**
 * Logs in a participant with their UID and password.
 *
 * @param {Object} params
 * @param {string} params.uid - SAMTA-XXXX format
 * @param {string} params.password
 * @returns {Promise<{ success, uid, name, token }>}
 */
export async function login({ uid, password }) {
  return apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ uid, password }),
  });
}

/**
 * Returns the currently authenticated user's profile.
 * Requires a valid token in localStorage.
 *
 * @returns {Promise<{ success, user }>}
 */
export async function getMe() {
  return apiFetch('/auth/me');
}

// ─── Sarvam TTS ───────────────────────────────────────────────────────────────

/**
 * Converts text to speech via the backend Sarvam TTS proxy.
 *
 * @param {string} text - Text to synthesise
 * @param {string} language - 'en' | 'hi'
 * @returns {Promise<Blob>} Audio blob (WAV format)
 */
export async function textToSpeech(text, language = 'en') {
  const token = localStorage.getItem('samta_token');

  const response = await fetch(`${BASE_URL}/sarvam/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ text, language }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || 'TTS request failed');
  }

  return response.blob();
}

// ─── Sarvam STT ───────────────────────────────────────────────────────────────

/**
 * Transcribes a WAV audio blob via the backend Sarvam STT proxy.
 *
 * @param {Blob} audioBlob - WAV audio blob from MediaRecorder
 * @param {string} language - 'en' | 'hi'
 * @returns {Promise<{ success, transcript, confidence }>}
 */
export async function speechToText(audioBlob, language = 'en') {
  const token = localStorage.getItem('samta_token');

  const formData = new FormData();
  formData.append('audio', audioBlob, 'recording.wav');
  formData.append('language', language);

  const response = await fetch(`${BASE_URL}/sarvam/stt`, {
    method: 'POST',
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      // Note: Do NOT set Content-Type here — browser sets it automatically
      // with the correct multipart boundary for FormData
    },
    body: formData,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || 'STT request failed');
  }

  return response.json();
}
