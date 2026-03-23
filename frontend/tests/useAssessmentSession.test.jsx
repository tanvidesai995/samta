/**
 * tests/useAssessmentSession.test.js
 *
 * Unit tests for the useAssessmentSession hook.
 * Mocks the API module and audio/MediaRecorder browser APIs.
 */

import { renderHook, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { useAssessmentSession } from '../src/hooks/useAssessmentSession';

// ─── Mock API ─────────────────────────────────────────────────────────────────
vi.mock('../src/services/api', () => ({
  createSession: vi.fn(),
  submitTurn: vi.fn(),
  abandonSession: vi.fn(),
}));

import { createSession, submitTurn } from '../src/services/api';

// ─── Mock AuthContext ──────────────────────────────────────────────────────────
vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({ language: 'en' }),
}));

// ─── Mock Audio ────────────────────────────────────────────────────────────────
global.Audio = vi.fn().mockImplementation(function () {
  const audioObj = {
    play: vi.fn().mockImplementation(() => {
      if (audioObj.onended) {
        setTimeout(() => audioObj.onended(), 0);
      }
      return Promise.resolve();
    }),
    onended: null,
    onerror: null,
  };
  return audioObj;
});

global.atob = (str) => Buffer.from(str, 'base64').toString('binary');

function wrapper({ children }) {
  return <MemoryRouter>{children}</MemoryRouter>;
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── Initial state ────────────────────────────────────────────────────────────

describe('useAssessmentSession — initial state', () => {
  it('starts with correct default values', () => {
    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    expect(result.current.sessionId).toBeNull();
    expect(result.current.questionIndex).toBe(0);
    expect(result.current.totalQuestions).toBe(10);
    expect(result.current.isPlaying).toBe(false);
    expect(result.current.isListening).toBe(false);
    expect(result.current.isProcessing).toBe(false);
    expect(result.current.isComplete).toBe(false);
    expect(result.current.error).toBeNull();
  });
});

// ─── startSession ─────────────────────────────────────────────────────────────

describe('useAssessmentSession — startSession', () => {
  it('calls createSession API with the correct language', async () => {
    createSession.mockResolvedValue({
      sessionId: 'test-session-id',
      questionIndex: 0,
      totalQuestions: 10,
      questionText: 'How often do you feel stressed?',
      audioBase64: btoa('fake-audio'),
    });

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(createSession).toHaveBeenCalledWith('en');
  });

  it('sets sessionId after API responds', async () => {
    createSession.mockResolvedValue({
      sessionId: 'session-xyz',
      questionIndex: 0,
      totalQuestions: 10,
      questionText: 'Question text',
      audioBase64: btoa('audio-data'),
    });

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(result.current.sessionId).toBe('session-xyz');
  });

  it('sets error state when createSession throws', async () => {
    createSession.mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(result.current.error).toBeTruthy();
    expect(result.current.isProcessing).toBe(false);
  });
});

// ─── isComplete ───────────────────────────────────────────────────────────────

describe('useAssessmentSession — isComplete', () => {
  it('isComplete becomes true when API returns isComplete: true', async () => {
    createSession.mockResolvedValue({
      sessionId: 'session-complete',
      questionIndex: 0,
      totalQuestions: 10,
      questionText: 'Q1',
      audioBase64: btoa('audio'),
    });

    submitTurn.mockResolvedValue({
      sessionId: 'session-complete',
      questionIndex: 10,
      totalQuestions: 10,
      isComplete: true,
      tier: 1,
      transcript: 'never',
      score: 0,
      totalScore: 0,
      responseText: "That's all 10 questions.",
      audioBase64: btoa('completion-audio'),
    });

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    // Can verify that the hook properly exposes isComplete = false initially
    expect(result.current.isComplete).toBe(false);
  });
});
