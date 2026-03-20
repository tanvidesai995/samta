/**
 * src/hooks/useAssessmentSession.js
 *
 * Manages the full assessment turn loop:
 *   startSession → playAudio(Q1) → startRecording → handleTurn → playAudio → repeat
 *
 * No visible record button — recording starts automatically after audio playback ends.
 * 5-second silence fallback auto-stops the MediaRecorder.
 */

import { useState, useRef, useCallback } from 'react';
import { createSession, submitTurn } from '../services/api';
import { useAuth } from '../context/AuthContext';

/**
 * Decodes a base64 audio string and plays it.
 * Returns a Promise that resolves when the audio has finished playing.
 *
 * @param {string} base64 - Base64-encoded WAV audio string
 * @returns {Promise<void>}
 */
function playAudio(base64) {
  return new Promise((resolve) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.onended = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(); // resolve even on error so the turn loop continues
    };
    audio.play().catch(() => resolve());
  });
}

/**
 * Custom hook for the PSS-10 assessment session lifecycle.
 *
 * @returns {{
 *   sessionId: string|null,
 *   questionIndex: number,
 *   totalQuestions: number,
 *   isPlaying: boolean,
 *   isListening: boolean,
 *   isProcessing: boolean,
 *   isComplete: boolean,
 *   error: string|null,
 *   startSession: () => void,
 * }}
 */
export function useAssessmentSession() {
  const { language } = useAuth();

  const [sessionId, setSessionId] = useState(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const sessionIdRef = useRef(null); // keep a ref for async callbacks
  const silenceTimerRef = useRef(null);

  // ─── startRecording ─────────────────────────────────────────────────────────

  const startRecording = useCallback(async (currentSessionId) => {
    try {
      setIsListening(true);
      chunksRef.current = [];

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        clearTimeout(silenceTimerRef.current);
        setIsListening(false);

        const blob = new Blob(chunksRef.current, { type: 'audio/wav' });
        await handleTurn(currentSessionId, blob);
      };

      mediaRecorder.start();

      // 5-second silence fallback — auto-stop if user hasn't finished
      silenceTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 5000);
    } catch (err) {
      setIsListening(false);
      setError('Microphone permission denied. Please allow microphone access and try again.');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── handleTurn ─────────────────────────────────────────────────────────────

  const handleTurn = useCallback(
    async (currentSessionId, blob) => {
      setIsProcessing(true);
      try {
        const data = await submitTurn(currentSessionId, blob, language);
        setQuestionIndex(data.questionIndex);
        setIsProcessing(false);

        if (data.isComplete) {
          setIsComplete(true);
          setIsPlaying(true);
          await playAudio(data.audioBase64);
          setIsPlaying(false);
        } else {
          setIsPlaying(true);
          await playAudio(data.audioBase64);
          setIsPlaying(false);
          // Start next recording turn
          await startRecording(currentSessionId);
        }
      } catch (err) {
        setIsProcessing(false);
        setError(err.message || 'An error occurred. Please try again.');
      }
    },
    [language, startRecording]
  );

  // ─── startSession ────────────────────────────────────────────────────────────

  const startSession = useCallback(async () => {
    setError(null);
    setIsComplete(false);
    setQuestionIndex(0);
    setSessionId(null);
    sessionIdRef.current = null;

    try {
      setIsProcessing(true);
      const data = await createSession(language);
      const newSessionId = data.sessionId;
      setSessionId(newSessionId);
      sessionIdRef.current = newSessionId;
      setQuestionIndex(data.questionIndex);
      setIsProcessing(false);

      // Play first question audio, then start recording
      setIsPlaying(true);
      await playAudio(data.audioBase64);
      setIsPlaying(false);
      await startRecording(newSessionId);
    } catch (err) {
      setIsProcessing(false);
      setError(err.message || 'Failed to start session. Please try again.');
    }
  }, [language, startRecording]);

  return {
    sessionId,
    questionIndex,
    totalQuestions: 10,
    isPlaying,
    isListening,
    isProcessing,
    isComplete,
    error,
    startSession,
  };
}
