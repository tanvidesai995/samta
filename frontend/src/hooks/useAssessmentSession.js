/**
 * src/hooks/useAssessmentSession.js
 *
 * Manages the full assessment turn loop:
 *   startSession → play intro → play Q1 → startRecording → handleTurn → repeat
 *
 * Audio is served from pre-recorded static files in /public/audio/{lang}/.
 * No base64 audio is transferred over the network.
 *
 * No visible record button — recording starts automatically after audio playback ends.
 * 5-second silence fallback auto-stops the MediaRecorder.
 * Text input is supported via handleTextTurn (bypasses audio recording for that turn).
 */

import { useState, useRef, useCallback } from 'react';
import { createSession, submitTurn, pauseSession } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getSupportedRecorderMimeType } from '../utils/mediaRecorder';

export function useAssessmentSession() {
  const { language } = useAuth();

  const [sessionId, setSessionId] = useState(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [currentQuestionText, setCurrentQuestionText] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreparingMic, setIsPreparingMic] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const sessionIdRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const activeAudioRef = useRef(null);
  const textSubmittedRef = useRef(false);
  const questionTextsRef = useRef([]); // [{questionIndex, questionText}] — text only, no audio

  // ─── Audio helpers ───────────────────────────────────────────────────────────

  const stopActiveAudio = useCallback(() => {
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.onended = null;
        activeAudioRef.current.onerror = null;
        activeAudioRef.current.pause();
        activeAudioRef.current.src = '';
      } catch {
        // no-op cleanup guard
      }
      activeAudioRef.current = null;
    }
  }, []);

  /**
   * Plays a pre-recorded audio file from /public/audio/{lang}/{key}.wav.
   * Resolves when the audio ends or errors.
   * Fades in over 80ms to mask any initial audio-context pop/click.
   */
  const playAudioFile = useCallback(
    (key) => {
      stopActiveAudio();
      const lang = language || 'en';

      return new Promise((resolve) => {
        const audio = new Audio(`/audio/${lang}/${key}.wav`);
        audio.volume = 0;
        activeAudioRef.current = audio;

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          stopActiveAudio();
          resolve();
        };

        audio.onended = finish;
        audio.onerror = finish;

        audio.play().then(() => {
          // Fade volume from 0 → 1 over 80ms to prevent initial click
          const FADE_MS = 80;
          const start = Date.now();
          const ramp = () => {
            if (!activeAudioRef.current || activeAudioRef.current !== audio) return;
            const elapsed = Date.now() - start;
            if (elapsed < FADE_MS) {
              audio.volume = elapsed / FADE_MS;
              requestAnimationFrame(ramp);
            } else {
              audio.volume = 1;
            }
          };
          requestAnimationFrame(ramp);
        }).catch(finish);
      });
    },
    [language, stopActiveAudio]
  );

  /**
   * Plays a sequence of audio keys in order, waiting for each to finish.
   */
  const playAudioSequence = useCallback(
    async (sequence) => {
      if (!Array.isArray(sequence)) return;
      for (const key of sequence) {
        await playAudioFile(key);
      }
    },
    [playAudioFile]
  );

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

        // Brief pause to let the browser audio context settle after recording
        // (prevents a loud pop/click at the start of playback audio)
        await new Promise((r) => setTimeout(r, 120));

        if (data.isComplete) {
          // Play ack only; complete.wav plays on CompletePage
          setIsPlaying(true);
          await playAudioSequence(data.audioSequence);
          setIsPlaying(false);
          setIsComplete(true);
        } else {
          // Play ack + next question (or retry/scale_reminder + same question)
          const nextQuestion = questionTextsRef.current[data.questionIndex];
          if (nextQuestion) {
            setCurrentQuestionText(nextQuestion.questionText);
          }
          setIsPlaying(true);
          await playAudioSequence(data.audioSequence);
          setIsPlaying(false);
          await startRecording(currentSessionId); // eslint-disable-line no-use-before-define
        }
      } catch (err) {
        setIsProcessing(false);
        setError(err.message || 'An error occurred. Please try again.');
      }
    },
    [language, playAudioSequence]
  );

  // ─── startRecording ─────────────────────────────────────────────────────────

  const startRecording = useCallback(
    async (currentSessionId) => {
      try {
        // Phase 1: acquiring mic — show "Get ready to speak"
        setIsPreparingMic(true);
        chunksRef.current = [];
        textSubmittedRef.current = false;

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const selectedMimeType = getSupportedRecorderMimeType();
        if (!selectedMimeType) {
          stream.getTracks().forEach((track) => track.stop());
          setIsPreparingMic(false);
          setError('This browser does not support audio recording. Please try Chrome or Safari.');
          return;
        }

        const mediaRecorder = new MediaRecorder(stream, { mimeType: selectedMimeType });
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
          setIsPreparingMic(false);

          if (textSubmittedRef.current) {
            textSubmittedRef.current = false;
            return;
          }

          const blob = new Blob(chunksRef.current, { type: selectedMimeType });
          await handleTurn(currentSessionId, blob);
        };

        mediaRecorder.start();

        // Phase 2: mic is live — update UI to "Listening..."
        setIsPreparingMic(false);
        setIsListening(true);

        silenceTimerRef.current = setTimeout(() => {
          if (mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop();
          }
        }, 5000);
      } catch {
        setIsPreparingMic(false);
        setIsListening(false);
        setError('Microphone permission denied. Please allow microphone access and try again.');
      }
    },
    [handleTurn]
  );

  // ─── handleTextTurn ─────────────────────────────────────────────────────────

  const handleTextTurn = useCallback(
    async (text) => {
      textSubmittedRef.current = true;
      clearTimeout(silenceTimerRef.current);
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      setIsListening(false);
      await handleTurn(sessionIdRef.current, null, text);
    },
    [handleTurn]
  );

  // ─── stopSession ─────────────────────────────────────────────────────────────

  const stopSession = useCallback(async () => {
    // Stop active recording without submitting the captured audio
    if (mediaRecorderRef.current?.state === 'recording') {
      textSubmittedRef.current = true; // prevent onstop from submitting
      mediaRecorderRef.current.stop();
    }
    clearTimeout(silenceTimerRef.current);
    stopActiveAudio();
    setIsPreparingMic(false);
    setIsListening(false);
    setIsPlaying(false);

    const idToStop = sessionIdRef.current;
    setSessionId(null);
    sessionIdRef.current = null;

    if (idToStop) {
      try {
        await pauseSession(idToStop);
      } catch {
        // no-op: best-effort pause; session will auto-expire or be abandoned
      }
    }
  }, [stopActiveAudio]);

  // ─── startSession ────────────────────────────────────────────────────────────

  const startSession = useCallback(async () => {
    setError(null);
    setIsComplete(false);
    setQuestionIndex(0);
    setCurrentQuestionText('');
    setLastTranscript('');
    setSessionId(null);
    sessionIdRef.current = null;
    questionTextsRef.current = [];

    try {
      setIsProcessing(true);
      const data = await createSession(language);
      const newSessionId = data.sessionId;
      setSessionId(newSessionId);
      sessionIdRef.current = newSessionId;

      const startIndex = data.currentQuestionIndex ?? 0;
      setQuestionIndex(startIndex);

      // Store question texts for display
      questionTextsRef.current = data.allQuestions || [];

      // Set current question text (first for new, current for resumed)
      const currentQ = (data.allQuestions || [])[startIndex];
      if (currentQ) {
        setCurrentQuestionText(currentQ.questionText);
      }

      setIsProcessing(false);

      // For a resumed session skip the intro; for a new session play the full intro
      setIsPlaying(true);
      if (data.isResuming) {
        await playAudioSequence(['scale_reminder', `question_${startIndex + 1}`]);
      } else {
        await playAudioSequence(['intro', 'scale_reminder', 'question_1']);
      }
      setIsPlaying(false);

      await startRecording(newSessionId);
    } catch (err) {
      setIsProcessing(false);
      setError(err.message || 'Failed to start session. Please try again.');
    }
  }, [language, playAudioSequence, startRecording]);

  return {
    sessionId,
    questionIndex,
    totalQuestions: 10,
    currentQuestionText,
    lastTranscript,
    isPlaying,
    isPreparingMic,
    isListening,
    isProcessing,
    isComplete,
    error,
    startSession,
    stopSession,
    handleTextTurn,
  };
}
