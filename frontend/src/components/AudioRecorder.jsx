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
 */

import { useEffect } from 'react';
import { useMediaRecorder } from '../hooks/useMediaRecorder';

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

  useEffect(() => {
    if (audioBlob && onRecordingComplete) {
      onRecordingComplete(audioBlob);
    }
  }, [audioBlob, onRecordingComplete]);

  const isNonWavFormat =
    mimeType && !mimeType.includes('wav') && !mimeType.includes('wave');

  return (
    <div className="flex flex-col items-center gap-3 p-4">
      {/* Microphone button */}
      <button
        onClick={isRecording ? stopRecording : startRecording}
        disabled={disabled}
        aria-label={isRecording ? labels.stopRecording : labels.startRecording}
        aria-pressed={isRecording}
        className={`flex items-center gap-2 px-7 py-3.5 text-base font-semibold rounded-full border-none text-white min-w-[200px] justify-center transition-colors ${
          disabled
            ? 'bg-gray-400 cursor-not-allowed'
            : isRecording
            ? 'bg-red-600 hover:bg-red-700 cursor-pointer'
            : 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer'
        }`}
      >
        {isRecording ? (
          <>
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
            {labels.recording}
          </>
        ) : (
          <>
            <span className="text-xl" aria-hidden="true">🎤</span>
            {labels.startRecording}
          </>
        )}
      </button>

      {/* Error message */}
      {error && (
        <p role="alert" className="text-red-600 text-sm text-center m-0">
          {error}
        </p>
      )}

      {/* MIME type warning */}
      {isNonWavFormat && (
        <p className="text-amber-600 text-xs text-center m-0 max-w-sm" aria-live="polite">
          {labels.mimeWarning}
        </p>
      )}

      {/* Audio playback */}
      {audioUrl && (
        <div className="flex flex-col items-center gap-2 w-full max-w-sm">
          <p className="text-sm text-gray-500 m-0">{labels.playback}</p>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio src={audioUrl} controls className="w-full" aria-label={labels.playback} />
          <button
            onClick={clearRecording}
            aria-label="Clear recording"
            className="text-xs px-3 py-1 rounded border border-gray-200 text-gray-500 hover:bg-gray-50 cursor-pointer bg-transparent transition-colors"
          >
            ✕ Clear
          </button>
        </div>
      )}
    </div>
  );
}
