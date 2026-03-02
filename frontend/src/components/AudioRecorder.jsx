/**
 * src/components/AudioRecorder.jsx
 *
 * Reusable audio recording component for the assessment flow.
 * Uses the useMediaRecorder hook for MediaRecorder management.
 *
 * Props:
 *   - onRecordingComplete(blob): called when a recording is finalised
 *   - language: 'en' | 'hi' (for UI label localisation)
 *   - disabled: prevents interaction (e.g. while TTS is playing)
 *
 * This component is intentionally UI-only in Milestone 1.
 * STT upload integration happens in Milestone 2.
 */

import { useEffect } from 'react';
import { useMediaRecorder } from '../hooks/useMediaRecorder';

// Simple localised labels — will be expanded in Milestone 2
const LABELS = {
  en: {
    startRecording: 'Start Recording',
    stopRecording: 'Stop Recording',
    recording: 'Recording...',
    playback: 'Your response',
    mimeWarning:
      'Note: Your browser does not support WAV recording natively. Audio will be converted before processing.',
  },
  hi: {
    startRecording: 'रिकॉर्डिंग शुरू करें',
    stopRecording: 'रिकॉर्डिंग रोकें',
    recording: 'रिकॉर्डिंग हो रही है...',
    playback: 'आपका जवाब',
    mimeWarning:
      'नोट: आपका ब्राउज़र WAV रिकॉर्डिंग सपोर्ट नहीं करता। ऑडियो को प्रोसेस करने से पहले कन्वर्ट किया जाएगा।',
  },
};

export function AudioRecorder({ onRecordingComplete, language = 'en', disabled = false }) {
  const {
    isRecording,
    startRecording,
    stopRecording,
    audioBlob,
    audioUrl,
    error,
    mimeType,
    clearRecording,
  } = useMediaRecorder();

  const labels = LABELS[language] || LABELS.en;

  // Notify parent component when a recording is ready
  useEffect(() => {
    if (audioBlob && onRecordingComplete) {
      onRecordingComplete(audioBlob);
    }
  }, [audioBlob, onRecordingComplete]);

  // Warn if browser is using a non-WAV format (needs conversion for Sarvam STT)
  const isNonWavFormat =
    mimeType && !mimeType.includes('wav') && !mimeType.includes('wave');

  return (
    <div style={styles.container}>
      {/* Microphone button */}
      <button
        onClick={isRecording ? stopRecording : startRecording}
        disabled={disabled}
        aria-label={isRecording ? labels.stopRecording : labels.startRecording}
        aria-pressed={isRecording}
        style={{
          ...styles.recordButton,
          ...(isRecording ? styles.recordButtonActive : {}),
          ...(disabled ? styles.recordButtonDisabled : {}),
        }}
      >
        {isRecording ? (
          <>
            <span style={styles.pulse} aria-hidden="true" />
            {labels.recording}
          </>
        ) : (
          <>
            <span style={styles.micIcon} aria-hidden="true">🎤</span>
            {labels.startRecording}
          </>
        )}
      </button>

      {/* Error message */}
      {error && (
        <p role="alert" style={styles.error}>
          {error}
        </p>
      )}

      {/* MIME type warning for non-WAV browsers */}
      {isNonWavFormat && (
        <p style={styles.warning} aria-live="polite">
          {labels.mimeWarning}
        </p>
      )}

      {/* Audio playback for recorded response */}
      {audioUrl && (
        <div style={styles.playbackContainer}>
          <p style={styles.playbackLabel}>{labels.playback}</p>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio
            src={audioUrl}
            controls
            style={styles.audioPlayer}
            aria-label={labels.playback}
          />
          <button
            onClick={clearRecording}
            style={styles.clearButton}
            aria-label="Clear recording"
          >
            ✕ Clear
          </button>
        </div>
      )}
    </div>
  );
}

// Inline styles — will be replaced with proper CSS/Tailwind in Milestone 2 UI pass
const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '12px',
    padding: '16px',
  },
  recordButton: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '14px 28px',
    fontSize: '16px',
    fontWeight: '600',
    borderRadius: '50px',
    border: 'none',
    cursor: 'pointer',
    backgroundColor: '#4F46E5',
    color: 'white',
    transition: 'background-color 0.2s',
    minWidth: '200px',
    justifyContent: 'center',
  },
  recordButtonActive: {
    backgroundColor: '#DC2626',
  },
  recordButtonDisabled: {
    backgroundColor: '#9CA3AF',
    cursor: 'not-allowed',
  },
  micIcon: {
    fontSize: '20px',
  },
  pulse: {
    display: 'inline-block',
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    backgroundColor: 'white',
    animation: 'pulse 1s infinite',
  },
  error: {
    color: '#DC2626',
    fontSize: '14px',
    textAlign: 'center',
    margin: 0,
  },
  warning: {
    color: '#D97706',
    fontSize: '13px',
    textAlign: 'center',
    margin: 0,
    maxWidth: '400px',
  },
  playbackContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
    width: '100%',
    maxWidth: '400px',
  },
  playbackLabel: {
    fontSize: '14px',
    color: '#6B7280',
    margin: 0,
  },
  audioPlayer: {
    width: '100%',
  },
  clearButton: {
    fontSize: '13px',
    padding: '6px 12px',
    borderRadius: '4px',
    border: '1px solid #D1D5DB',
    cursor: 'pointer',
    backgroundColor: 'transparent',
    color: '#6B7280',
  },
};
