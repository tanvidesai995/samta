/**
 * src/pages/AssessmentPage.jsx
 *
 * The main assessment flow page.
 * Drives the useAssessmentSession turn loop automatically on mount.
 * Displays question text, scale legend, and "You said:" transcript.
 * Accepts typed answers (0–4) as an alternative to voice via text input.
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAssessmentSession } from '../hooks/useAssessmentSession';
import styles from './AssessmentPage.module.css';

const STOP_LABEL = { en: 'Stop & Resume Later', hi: 'रोकें और बाद में जारी रखें' };

const STATUS_TEXT = {
  en: {
    playing: 'Speaking...',
    preparingMic: 'Get ready to speak...',
    listening: 'Listening — speak now',
    processing: 'Processing...',
    waiting: 'Get ready...',
  },
  hi: {
    playing: 'Bol raha hoon...',
    preparingMic: 'Bolne ke liye taiyaar ho jaiye...',
    listening: 'Sun raha hoon — abhi bolein',
    processing: 'Prakriya ho raha hai...',
    waiting: 'Tayaar ho jaiye...',
  },
};

const SCALE_LABELS = {
  en: '0 = Never  |  1 = Almost Never  |  2 = Sometimes  |  3 = Fairly Often  |  4 = Very Often',
  hi: '0 = Kabhi Nahi  |  1 = Bahut Kam  |  2 = Kabhi Kabhi  |  3 = Aksar  |  4 = Hamesha',
};

export function AssessmentPage() {
  const navigate = useNavigate();
  const { language } = useAuth();
  const {
    questionIndex,
    totalQuestions,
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
  } = useAssessmentSession();

  const handleStop = async () => {
    await stopSession();
    navigate('/language-select');
  };

  const [textInput, setTextInput] = useState('');

  useEffect(() => {
    startSession();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isComplete) {
      navigate('/complete');
    }
  }, [isComplete, navigate]);

  const lang = language || 'en';
  const statusMap = STATUS_TEXT[lang] || STATUS_TEXT.en;

  const statusText = isPlaying
    ? statusMap.playing
    : isListening
    ? statusMap.listening
    : isPreparingMic
    ? statusMap.preparingMic
    : isProcessing
    ? statusMap.processing
    : statusMap.waiting;

  const displayQuestionNumber = totalQuestions > 0 ? Math.min(questionIndex + 1, totalQuestions) : 0;
  const progressPct = totalQuestions > 0 ? (displayQuestionNumber / totalQuestions) * 100 : 0;

  const handleTextSubmit = (e) => {
    e.preventDefault();
    const val = textInput.trim();
    if (val === '' || !isListening) return;
    setTextInput('');
    handleTextTurn(val);
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-6"
      style={{ background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)' }}
    >
      {/* Progress bar */}
      <div className="fixed top-0 left-0 right-0 h-1.5 bg-white/10 flex items-center">
        <div
          className="progress-bar h-full transition-[width] duration-500 ease-out rounded-r-sm"
          style={{
            width: `${progressPct}%`,
            background: 'linear-gradient(90deg, #7c3aed, #a78bfa)',
          }}
        />
      </div>
      <span className="fixed top-3.5 right-5 text-xs text-white/60 font-medium tracking-widest">
        {displayQuestionNumber} / {totalQuestions}
      </span>

      {/* Stop / pause session */}
      <button
        onClick={handleStop}
        className="fixed top-3 left-5 text-xs text-white/40 hover:text-white/70 transition-colors border-none bg-transparent cursor-pointer px-0 py-0"
        title={STOP_LABEL[lang] || STOP_LABEL.en}
      >
        ✕ {STOP_LABEL[lang] || STOP_LABEL.en}
      </button>

      {/* Central content */}
      <div className="flex flex-col items-center gap-6 w-full max-w-lg">
        {/* Animated pulse circle */}
        <div className={`${styles.pulseCircle} ${isListening ? styles.pulseActive : isPreparingMic ? styles.pulseReady : ''}`} />

        <p className="text-2xl font-semibold text-white/90 tracking-wide text-center m-0" aria-live="polite">
          {statusText}
        </p>

        {/* Current question text */}
        {currentQuestionText && (
          <p
            className="text-base text-white/80 text-center leading-relaxed m-0 px-2"
            aria-live="polite"
          >
            {currentQuestionText}
          </p>
        )}

        {/* Scale legend */}
        <p className="text-xs text-white/50 text-center m-0 tracking-wide">
          {SCALE_LABELS[lang] || SCALE_LABELS.en}
        </p>

        {/* "You said" transcript */}
        {lastTranscript && (
          <p className="text-sm text-white/60 italic text-center m-0">
            You said: &ldquo;{lastTranscript}&rdquo;
          </p>
        )}

        {/* Text input alternative */}
        <form
          onSubmit={handleTextSubmit}
          className="flex gap-2 items-center"
          aria-label="Type your answer"
        >
          <input
            type="number"
            min="0"
            max="4"
            step="1"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            disabled={!isListening}
            placeholder="Or type 0–4"
            className="w-28 rounded-lg px-3 py-2 text-center text-white text-sm font-semibold outline-none disabled:opacity-30"
            style={{
              background: 'rgba(255,255,255,0.1)',
              border: '1px solid rgba(167,139,250,0.4)',
            }}
          />
          <button
            type="submit"
            disabled={!isListening || textInput === ''}
            className="rounded-lg px-4 py-2 text-sm font-semibold text-white border-none cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #a78bfa)' }}
          >
            {lang === 'hi' ? 'भेजें' : 'Submit'}
          </button>
        </form>

        {/* Error display */}
        {error && (
          <div
            className="rounded-2xl p-6 text-center max-w-xs backdrop-blur-sm"
            style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)' }}
            role="alert"
          >
            <p className="text-red-300 text-sm mb-3 m-0">{error}</p>
            <button
              onClick={startSession}
              aria-label="Try again"
              className="text-white border-none rounded-lg px-6 py-2.5 text-sm font-semibold cursor-pointer hover:opacity-90 transition-opacity"
              style={{ background: 'linear-gradient(135deg, #7c3aed, #a78bfa)' }}
            >
              {lang === 'hi' ? 'Phir koshish karein' : 'Try again'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
