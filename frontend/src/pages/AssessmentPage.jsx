/**
 * src/pages/AssessmentPage.jsx
 *
 * The main assessment flow page.
 * Drives the useAssessmentSession turn loop automatically on mount.
 * No visible record button — recording starts automatically after audio.
 */

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAssessmentSession } from '../hooks/useAssessmentSession';
import styles from './AssessmentPage.module.css';

const STATUS_TEXT = {
  en: {
    playing: 'Speaking...',
    listening: 'Listening...',
    processing: 'Processing...',
    waiting: 'Get ready...',
  },
  hi: {
    playing: 'Bol raha hoon...',
    listening: 'Sun raha hoon...',
    processing: 'Prakriya ho raha hai...',
    waiting: 'Tayaar ho jaiye...',
  },
};

export function AssessmentPage() {
  const navigate = useNavigate();
  const { language } = useAuth();
  const {
    questionIndex,
    totalQuestions,
    isPlaying,
    isListening,
    isProcessing,
    isComplete,
    error,
    startSession,
  } = useAssessmentSession();

  // Start session on mount
  useEffect(() => {
    startSession();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Navigate to complete page when assessment finishes
  useEffect(() => {
    if (isComplete) {
      setTimeout(() => navigate('/complete'), 1500); // small delay for final audio
    }
  }, [isComplete, navigate]);

  const lang = language || 'en';
  const statusMap = STATUS_TEXT[lang] || STATUS_TEXT.en;

  const statusText = isPlaying
    ? statusMap.playing
    : isListening
    ? statusMap.listening
    : isProcessing
    ? statusMap.processing
    : statusMap.waiting;

  const progressPct = (questionIndex / totalQuestions) * 100;

  return (
    <div className="assessment-page">
      {/* Progress bar */}
      <div className="progress-container">
        <div className="progress-bar" style={{ width: `${progressPct}%` }} />
        <span className="progress-label">
          {questionIndex} / {totalQuestions}
        </span>
      </div>

      {/* Central status area */}
      <div className="status-area">
        {/* Animated pulse circle — visible only while listening */}
        <div className={`pulse-circle ${isListening ? 'pulse-active' : ''}`} />

        <p className="status-text" aria-live="polite">
          {statusText}
        </p>

        {/* Error display */}
        {error && (
          <div className="error-box" role="alert">
            <p className="error-message">{error}</p>
            <button
              className="retry-btn"
              onClick={startSession}
              aria-label="Try again"
            >
              {lang === 'hi' ? 'Phir koshish karein' : 'Try again'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
