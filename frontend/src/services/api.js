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

  // Don't force Content-Type for FormData (browser sets multipart boundary)
  const headers = options.skipContentType
    ? { ...(token && { Authorization: `Bearer ${token}` }), ...options.headers }
    : {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
        ...options.headers,
      };

  const { skipContentType: _, ...fetchOptions } = options;

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...fetchOptions,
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

// â”€â”€â”€ Auth â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Registers a new participant.
 *
 * @param {Object} params
 * @param {string} params.name
 * @param {string} params.password
 * @returns {Promise<{ success, uid, name, token, message }>}
 */
function decodeJwtPayload(token) {
  if (typeof token !== 'string') {
    return null;
  }

  const parts = token.split('.');
  if (parts.length < 2) {
    return null;
  }

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

function normalizeAuthResponse(data) {
  if (data?.user) {
    return data;
  }

  const payload = decodeJwtPayload(data?.token);
  if (!payload) {
    return data;
  }

  return {
    ...data,
    user: {
      id: payload.sub ?? payload.id,
      uid: data.uid ?? payload.uid,
      name: data.name ?? payload.name,
      role: payload.role ?? 'user',
    },
  };
}

export async function register({ name, password }) {
  return normalizeAuthResponse(await apiFetch('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, password }),
  }));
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
  return normalizeAuthResponse(await apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ uid, password }),
  }));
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

// â”€â”€â”€ Sarvam TTS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

// â”€â”€â”€ Sarvam STT â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
      // Note: Do NOT set Content-Type here â€” browser sets it automatically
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

// â”€â”€â”€ Session â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Creates a new PSS-10 assessment session.
 * Pre-generates TTS for all 10 questions and the retry prompt.
 *
 * @param {string} language - 'en' | 'hi'
 * @returns {Promise<{ sessionId, currentQuestionIndex, totalQuestions, allQuestions, retryAudioBase64 }>}
 */
export async function createSession(language) {
  return apiFetch('/sessions', {
    method: 'POST',
    body: JSON.stringify({ language }),
  });
}

/**
 * Submits one turn (audio or text) and receives the response prompt.
 * For audio turns, pass audioBlob and leave text null.
 * For text turns, pass text (0â€“4) and leave audioBlob null.
 *
 * @param {string} sessionId
 * @param {Blob|null} audioBlob - WAV audio blob from MediaRecorder, or null for text turn
 * @param {string} language - 'en' | 'hi'
 * @param {string|null} text - Typed answer (e.g. "2"), or null for audio turn
 * @returns {Promise<{ isComplete, questionIndex, tier, transcript, score, totalScore?, responseText, audioBase64 }>}
 */
export async function submitTurn(sessionId, audioBlob, language, text = null) {
  if (text !== null) {
    // Text-only turn: send as JSON, backend skips STT
    return apiFetch(`/sessions/${sessionId}/turn`, {
      method: 'POST',
      body: JSON.stringify({ language, text }),
    });
  }
  // Audio turn: multipart FormData
  const formData = new FormData();
  formData.append('audio', audioBlob, 'response.wav');
  formData.append('language', language);
  // skipContentType: true â€” browser sets multipart boundary automatically
  return apiFetch(`/sessions/${sessionId}/turn`, {
    method: 'POST',
    body: formData,
    skipContentType: true,
  });
}

/**
 * Returns current session state (for resume on page refresh).
 *
 * @param {string} sessionId
 * @returns {Promise<{ session, currentQuestion }>}
 */
export async function getSession(sessionId) {
  return apiFetch(`/sessions/${sessionId}`);
}

/**
 * Marks a session as abandoned.
 *
 * @param {string} sessionId
 * @returns {Promise<{ success }>}
 */
export async function abandonSession(sessionId) {
  return apiFetch(`/sessions/${sessionId}/abandon`, { method: 'PATCH' });
}

// â”€â”€â”€ Admin â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Fetches paginated session list (admin only).
 *
 * @param {number} page - 1-based page number
 * @returns {Promise<{ sessions, pagination }>}
 */
export async function adminListSessions(page = 1) {
  return apiFetch(`/admin/sessions?page=${page}`);
}

/**
 * Fetches session detail with all responses (admin only).
 *
 * @param {string} sessionId
 * @returns {Promise<{ session, responses }>}
 */
export async function adminGetSession(sessionId) {
  return apiFetch(`/admin/sessions/${sessionId}`);
}

/**
 * Triggers a CSV download of all completed sessions (admin only).
 * Returns void â€” triggers browser file download directly.
 */
export async function adminExportCsv() {
  const token = localStorage.getItem('samta_token');
  const res = await fetch(`${BASE_URL}/admin/export`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Export failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'samta-export.csv';
  a.click();
  URL.revokeObjectURL(url);
}
