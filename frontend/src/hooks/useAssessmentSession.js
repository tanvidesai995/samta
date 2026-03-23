/**
 * src/hooks/useAssessmentSession.js
 *
 * Manages the full assessment turn loop:
 *   startSession → cache all question audios → playAudio(Q1) → startRecording → handleTurn → repeat
 *
 * No visible record button — recording starts automatically after audio playback ends.
 * 5-second silence fallback auto-stops the MediaRecorder.
 * Text input is supported via handleTextTurn (bypasses audio recording for that turn).
 */

import { useState, useRef, useCallback } from 'react';
import { createSession, submitTurn, abandonSession } from '../services/api';
import { useAuth } from '../context/AuthContext';

/**
 * Custom hook for the PSS-10 assessment session lifecycle.
 *
 * @returns {{
 *   sessionId: string|null,
 *   questionIndex: number,
 *   totalQuestions: number,
 *   currentQuestionText: string,
 *   lastTranscript: string,
 *   isPlaying: boolean,
 *   isListening: boolean,
 *   isProcessing: boolean,
 *   isComplete: boolean,
 *   error: string|null,
 *   startSession: () => void,
 *   handleTextTurn: (text: string) => void,
 * }}
 */
export function useAssessmentSession() {
  const { language } = useAuth();

  const [sessionId, setSessionId] = useState(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [currentQuestionText, setCurrentQuestionText] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const sessionIdRef = useRef(null); // keep a ref for async callbacks
  const silenceTimerRef = useRef(null);
  const activeAudioRef = useRef(null);
  const activeAudioUrlRef = useRef(null);
  const textSubmittedRef = useRef(false); // prevents double-processing when text is submitted during recording
  const questionsCacheRef = useRef([]); // [{questionIndex, questionText, audioBase64}]
  const retryAudioCacheRef = useRef(null); // preloaded retry prompt base64

  const stopActiveAudio = useCallback(() => {
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.onended = null;
        activeAudioRef.current.onerror = null;
        if (typeof activeAudioRef.current.pause === 'function') {
          activeAudioRef.current.pause();
        }
        activeAudioRef.current.src = '';
      } catch {
        // no-op cleanup guard
      }
      activeAudioRef.current = null;
    }

    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
  }, []);

  const playAudio = useCallback(async (base64) => {
    stopActiveAudio();

    return new Promise((resolve) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);

      activeAudioRef.current = audio;
      activeAudioUrlRef.current = url;

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        stopActiveAudio();
        resolve();
      };

      audio.onended = finish;
      audio.onerror = finish;
      audio.play().catch(finish);
    });
  }, [stopActiveAudio]);

  // ─── handleTurn ─────────────────────────────────────────────────────────────

  const handleTurn = useCallback(
    async (currentSessionId, blob, text = null) => {
      setIsProcessing(true);
      setLastTranscript('');
      try {
        const data = await submitTurn(currentSessionId, blob, language, text);
        setQuestionIndex(data.questionIndex);
        setLastTranscript(data.transcript || '');
        setIsProcessing(false);

        if (data.isComplete) {
          // Play completion audio (ack + completion message)
          setIsPlaying(true);
          await playAudio(data.audioBase64);
          setIsPlaying(false);
          setIsComplete(true);
        } else if (data.score !== null) {
          // Scored non-final turn: play ack audio, then cached next question audio
          setIsPlaying(true);
          await playAudio(data.audioBase64); // ack only
          const next = questionsCacheRef.current[data.questionIndex];
          if (next) {
            setCurrentQuestionText(next.questionText);
            await playAudio(next.audioBase64); // cached question
          }
          setIsPlaying(false);
          await startRecording(currentSessionId); // eslint-disable-line no-use-before-define
        } else {
          // Retry (tier 2) or scale reminder (tier 3)
          setIsPlaying(true);
          if (data.tier === 2 && retryAudioCacheRef.current) {
            // Use preloaded retry audio (no audioBase64 returned from backend for tier 2)
            await playAudio(retryAudioCacheRef.current);
          } else if (data.audioBase64) {
            // Tier 3 scale reminder: audio generated by backend
            await playAudio(data.audioBase64);
          }
          setIsPlaying(false);
          await startRecording(currentSessionId); // eslint-disable-line no-use-before-define
        }
      } catch (err) {
        setIsProcessing(false);
        setError(err.message || 'An error occurred. Please try again.');
      }
    },
    [language, playAudio]
  );

  // ─── startRecording ─────────────────────────────────────────────────────────

  const startRecording = useCallback(async (currentSessionId) => {
    try {
      setIsListening(true);
      chunksRef.current = [];
      textSubmittedRef.current = false; // reset flag at start of each recording turn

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

        // If text was submitted during this recording turn, discard the audio blob
        if (textSubmittedRef.current) {
          textSubmittedRef.current = false;
          return;
        }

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
  }, [handleTurn]);

  // ─── handleTextTurn ─────────────────────────────────────────────────────────

  const handleTextTurn = useCallback(
    async (text) => {
      // Mark that text was submitted — onstop handler will discard the audio blob
      textSubmittedRef.current = true;
      clearTimeout(silenceTimerRef.current);
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop(); // fires onstop, which no-ops due to flag
      }
      setIsListening(false);
      await handleTurn(sessionIdRef.current, null, text);
    },
    [handleTurn]
  );

  // ─── startSession ────────────────────────────────────────────────────────────

  const startSession = useCallback(async () => {
    setError(null);
    setIsComplete(false);
    setQuestionIndex(0);
    setCurrentQuestionText('');
    setLastTranscript('');
    setSessionId(null);
    sessionIdRef.current = null;
    questionsCacheRef.current = [];
    retryAudioCacheRef.current = null;

    try {
      setIsProcessing(true);
      const data = await createSession(language);
      const newSessionId = data.sessionId;
      setSessionId(newSessionId);
      sessionIdRef.current = newSessionId;
      setQuestionIndex(data.currentQuestionIndex ?? 0);

      // Cache all question audios and retry audio
      questionsCacheRef.current = data.allQuestions || [];
      retryAudioCacheRef.current = data.retryAudioBase64 || null;

      // Set first question text
      const firstQuestion = (data.allQuestions || [])[0];
      if (firstQuestion) {
        setCurrentQuestionText(firstQuestion.questionText);
      }

      setIsProcessing(false);

      // Play first question audio from cache
      if (firstQuestion) {
        setIsPlaying(true);
        await playAudio(firstQuestion.audioBase64);
        setIsPlaying(false);
      }

      await startRecording(newSessionId);
    } catch (err) {
      setIsProcessing(false);
      setError(err.message || 'Failed to start session. Please try again.');
    }
  }, [language, playAudio, startRecording]);

  return {
    sessionId,
    questionIndex,
    totalQuestions: 10,
    currentQuestionText,
    lastTranscript,
    isPlaying,
    isListening,
    isProcessing,
    isComplete,
    error,
    startSession,
    handleTextTurn,
  };
}
