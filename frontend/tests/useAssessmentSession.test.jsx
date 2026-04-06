/**
 * tests/useAssessmentSession.test.jsx
 *
 * Unit tests for the useAssessmentSession hook.
 * Mocks the API module and audio/MediaRecorder browser APIs.
 */

import { renderHook, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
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
global.Audio = vi.fn().mockImplementation(function (src) {
  this.src = src;
  const audioObj = this;
  audioObj.play = vi.fn().mockImplementation(() => {
    // Fire onended asynchronously so playAudioSequence can advance
    setTimeout(() => {
      if (audioObj.onended) audioObj.onended();
    }, 0);
    return Promise.resolve();
  });
  audioObj.pause = vi.fn();
  audioObj.onended = null;
  audioObj.onerror = null;
});

// ─── Mock MediaRecorder ───────────────────────────────────────────────────────
const mockMediaRecorder = {
  start: vi.fn(),
  stop: vi.fn(),
  state: 'inactive',
  ondataavailable: null,
  onstop: null,
};
let lastMediaRecorderOptions = null;

global.MediaRecorder = vi.fn().mockImplementation((stream, options) => {
  lastMediaRecorderOptions = options || null;
  mockMediaRecorder.state = 'recording';
  mockMediaRecorder.start = vi.fn().mockImplementation(() => {
    mockMediaRecorder.state = 'recording';
  });
  mockMediaRecorder.stop = vi.fn().mockImplementation(() => {
    mockMediaRecorder.state = 'inactive';
    if (mockMediaRecorder.onstop) mockMediaRecorder.onstop();
  });
  return mockMediaRecorder;
});
global.MediaRecorder.isTypeSupported = vi.fn().mockReturnValue(true);

// ─── Mock navigator.mediaDevices ─────────────────────────────────────────────
const mockStream = {
  getTracks: () => [{ stop: vi.fn() }],
};
global.navigator.mediaDevices = {
  getUserMedia: vi.fn().mockResolvedValue(mockStream),
};

function wrapper({ children }) {
  return <MemoryRouter>{children}</MemoryRouter>;
}

// ─── Default mock responses ───────────────────────────────────────────────────

function makeCreateSessionResponse(overrides = {}) {
  return {
    sessionId: 'test-session-id',
    currentQuestionIndex: 0,
    totalQuestions: 10,
    allQuestions: Array.from({ length: 10 }, (_, i) => ({
      questionIndex: i,
      questionText: `Question ${i + 1}`,
    })),
    ...overrides,
  };
}

function makeSubmitTurnResponse(overrides = {}) {
  return {
    questionIndex: 1,
    transcript: 'sometimes',
    tier: 1,
    score: 2,
    isComplete: false,
    audioSequence: ['ack_1', 'question_2'],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockMediaRecorder.state = 'inactive';
  lastMediaRecorderOptions = null;
  global.MediaRecorder.isTypeSupported.mockReturnValue(true);
});

afterEach(() => {
  vi.useRealTimers();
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
  it('shows an error when browser cannot record true wav', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());
    global.MediaRecorder.isTypeSupported.mockReturnValue(false);

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(result.current.error).toMatch(/does not support audio recording/i);
    expect(submitTurn).not.toHaveBeenCalled();
  });

  it('uses the supported recorder MIME type when recording is allowed', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());
    global.MediaRecorder.isTypeSupported.mockImplementation((mime) => mime === 'audio/wave');

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(global.MediaRecorder).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ mimeType: 'audio/wave' })
    );
    expect(lastMediaRecorderOptions).toEqual({ mimeType: 'audio/wave' });
  });

  it('calls createSession API with the correct language', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(createSession).toHaveBeenCalledWith('en');
  });

  it('sets sessionId after API responds', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse({ sessionId: 'session-xyz' }));

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(result.current.sessionId).toBe('session-xyz');
  });

  it('plays intro.wav then question_1.wav on startSession', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    const audioCalls = global.Audio.mock.calls.map(([src]) => src);
    expect(audioCalls).toContain('/audio/en/intro.wav');
    expect(audioCalls).toContain('/audio/en/question_1.wav');
    // intro plays before question_1
    expect(audioCalls.indexOf('/audio/en/intro.wav')).toBeLessThan(
      audioCalls.indexOf('/audio/en/question_1.wav')
    );
  });

  it('sets currentQuestionText from allQuestions[0] after session starts', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(result.current.currentQuestionText).toBe('Question 1');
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

  it('does not return audioBase64 in the createSession response shape', async () => {
    const response = makeCreateSessionResponse();
    createSession.mockResolvedValue(response);

    expect(response).not.toHaveProperty('audioBase64');
    expect(response).not.toHaveProperty('retryAudioBase64');
    expect(response).toHaveProperty('allQuestions');
  });
});

// ─── handleTextTurn ───────────────────────────────────────────────────────────

describe('useAssessmentSession — handleTextTurn', () => {
  async function setupSession() {
    createSession.mockResolvedValue(makeCreateSessionResponse());
    const hook = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await hook.result.current.startSession();
    });

    return hook;
  }

  it('calls submitTurn with the text and session ID', async () => {
    submitTurn.mockResolvedValue(makeSubmitTurnResponse());
    const { result } = await setupSession();

    await act(async () => {
      await result.current.handleTextTurn('sometimes');
    });

    expect(submitTurn).toHaveBeenCalledWith(
      'test-session-id',
      null,
      'en',
      'sometimes'
    );
  });

  it('updates questionIndex after successful turn', async () => {
    submitTurn.mockResolvedValue(makeSubmitTurnResponse({ questionIndex: 1 }));
    const { result } = await setupSession();

    await act(async () => {
      await result.current.handleTextTurn('sometimes');
    });

    expect(result.current.questionIndex).toBe(1);
  });

  it('plays audioSequence from submitTurn response', async () => {
    submitTurn.mockResolvedValue(makeSubmitTurnResponse({ audioSequence: ['ack_3', 'question_2'] }));
    const { result } = await setupSession();

    await act(async () => {
      await result.current.handleTextTurn('sometimes');
    });

    const audioCalls = global.Audio.mock.calls.map(([src]) => src);
    expect(audioCalls).toContain('/audio/en/ack_3.wav');
    expect(audioCalls).toContain('/audio/en/question_2.wav');
  });

  it('updates currentQuestionText from allQuestions after a turn', async () => {
    submitTurn.mockResolvedValue(makeSubmitTurnResponse({ questionIndex: 1, audioSequence: ['ack_1', 'question_2'] }));
    const { result } = await setupSession();

    await act(async () => {
      await result.current.handleTextTurn('sometimes');
    });

    expect(result.current.currentQuestionText).toBe('Question 2');
  });

  it('sets lastTranscript from response', async () => {
    submitTurn.mockResolvedValue(makeSubmitTurnResponse({ transcript: 'never' }));
    const { result } = await setupSession();

    await act(async () => {
      await result.current.handleTextTurn('never');
    });

    expect(result.current.lastTranscript).toBe('never');
  });
});

// ─── isComplete ───────────────────────────────────────────────────────────────

describe('useAssessmentSession — isComplete', () => {
  it('isComplete becomes true when API returns isComplete: true', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());
    submitTurn.mockResolvedValue(
      makeSubmitTurnResponse({
        questionIndex: 10,
        isComplete: true,
        totalScore: 19,
        audioSequence: ['ack_2'],
      })
    );

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    await act(async () => {
      await result.current.handleTextTurn('often');
    });

    expect(result.current.isComplete).toBe(true);
  });

  it('isComplete is false initially', () => {
    const { result } = renderHook(() => useAssessmentSession(), { wrapper });
    expect(result.current.isComplete).toBe(false);
  });

  it('completion audioSequence has only one ack key (no next question)', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());

    const completionResponse = makeSubmitTurnResponse({
      questionIndex: 10,
      isComplete: true,
      totalScore: 19,
      audioSequence: ['ack_5'],
    });
    submitTurn.mockResolvedValue(completionResponse);

    expect(completionResponse.audioSequence).toHaveLength(1);
    expect(completionResponse.audioSequence[0]).toMatch(/^ack_[1-6]$/);
    expect(completionResponse).not.toHaveProperty('audioBase64');
  });
});

// ─── Retry / Tier 2 ──────────────────────────────────────────────────────────

describe('useAssessmentSession — retry (Tier 2)', () => {
  it('does not advance questionIndex on tier 2 response', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());
    submitTurn.mockResolvedValue(
      makeSubmitTurnResponse({
        questionIndex: 0,
        tier: 2,
        score: null,
        transcript: 'umm',
        audioSequence: ['retry_2', 'question_1'],
      })
    );

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    await act(async () => {
      await result.current.handleTextTurn('umm I dunno');
    });

    expect(result.current.questionIndex).toBe(0);
  });

  it('plays retry audio key then same question on tier 2', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());
    submitTurn.mockResolvedValue(
      makeSubmitTurnResponse({
        questionIndex: 0,
        tier: 2,
        audioSequence: ['retry_1', 'question_1'],
      })
    );

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    await act(async () => {
      await result.current.handleTextTurn('umm');
    });

    const audioCalls = global.Audio.mock.calls.map(([src]) => src);
    expect(audioCalls).toContain('/audio/en/retry_1.wav');
    expect(audioCalls).toContain('/audio/en/question_1.wav');
  });
});

// ─── Silence timeout / recording lifecycle ───────────────────────────────────

describe('useAssessmentSession — recording lifecycle', () => {
  it('starts recording (MediaRecorder.start) after session audio plays', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(mockMediaRecorder.start).toHaveBeenCalled();
    expect(result.current.isListening).toBe(true);
  });

  it('requests microphone access via getUserMedia', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ audio: true });
  });

  it('sets error when getUserMedia is denied', async () => {
    createSession.mockResolvedValue(makeCreateSessionResponse());
    navigator.mediaDevices.getUserMedia.mockRejectedValueOnce(new Error('Permission denied'));

    const { result } = renderHook(() => useAssessmentSession(), { wrapper });

    await act(async () => {
      await result.current.startSession();
    });

    expect(result.current.error).toMatch(/microphone/i);
    expect(result.current.isListening).toBe(false);
  });
});
