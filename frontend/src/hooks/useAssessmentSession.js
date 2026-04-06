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
import { createSession, submitTurn } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getSupportedRecorderMimeType } from '../utils/mediaRecorder';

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
   */
  const playAudioFile = useCallback(
    (key) => {
      stopActiveAudio();
      const lang = language || 'en';

      return new Promise((resolve) => {
        const audio = new Audio(`/audio/${lang}/${key}.wav`);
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
        audio.play().catch(finish);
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
        setIsListening(true);
        chunksRef.current = [];
        textSubmittedRef.current = false;

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const selectedMimeType = getSupportedRecorderMimeType();
        if (!selectedMimeType) {
          stream.getTracks().forEach((track) => track.stop());
<<<<<<< HEAD
          setError('This browser does not support audio recording. Please try Chrome or Safari.');
=======
          setError('This browser cannot record WAV audio for the assessment.');
>>>>>>> review-findings-remediation
          setIsListening(false);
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

          if (textSubmittedRef.current) {
            textSubmittedRef.current = false;
            return;
          }

          const blob = new Blob(chunksRef.current, { type: selectedMimeType });
          await handleTurn(currentSessionId, blob);
        };

        mediaRecorder.start();

        silenceTimerRef.current = setTimeout(() => {
          if (mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop();
          }
        }, 5000);
      } catch {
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
      setQuestionIndex(data.currentQuestionIndex ?? 0);

      // Store question texts for display
      questionTextsRef.current = data.allQuestions || [];

      // Set first question text
      const firstQuestion = (data.allQuestions || [])[0];
      if (firstQuestion) {
        setCurrentQuestionText(firstQuestion.questionText);
      }

      setIsProcessing(false);

      // Play intro then first question
      setIsPlaying(true);
      await playAudioSequence(['intro', 'question_1']);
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
    isListening,
    isProcessing,
    isComplete,
    error,
    startSession,
    handleTextTurn,
  };
}
