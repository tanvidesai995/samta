/**
 * src/hooks/useMediaRecorder.js
 *
 * Custom React hook for recording audio via the MediaRecorder API.
 *
 * Captures audio in WAV format (required by Sarvam STT streaming API).
 * Note: Not all browsers support WAV natively via MediaRecorder.
 * Preferred MIME type order: audio/wav → audio/wave → audio/webm (fallback).
 *
 * ⚠️ IMPORTANT for Milestone 2:
 *   If the browser records in audio/webm (fallback), the audio will need
 *   to be converted to WAV before sending to Sarvam STT.
 *   The actualMimeType field on the returned blob indicates the format used.
 *   Server-side conversion (ffmpeg) or client-side conversion (audiobuffer)
 *   should be implemented in Milestone 2 if browser compatibility is required.
 *
 * Usage:
 *   const { isRecording, startRecording, stopRecording, audioBlob, error } = useMediaRecorder();
 *
 * Returns:
 *   - isRecording: boolean
 *   - startRecording(): void — requests mic permission and starts recording
 *   - stopRecording(): void — stops and finalises the audio blob
 *   - audioBlob: Blob|null — WAV audio blob when recording is complete
 *   - audioUrl: string|null — Object URL for <audio> playback
 *   - error: string|null — permission or browser support errors
 *   - clearRecording(): void — resets blob and URL
 *   - mimeType: string — MIME type actually used
 */

import { useState, useRef, useCallback } from 'react';

// Preferred audio formats in priority order
// Sarvam STT streaming requires WAV or PCM — no other formats supported
const PREFERRED_MIME_TYPES = [
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/webm;codecs=pcm', // Some browsers support PCM in webm container
  'audio/webm',            // Fallback — requires server-side conversion in M2
];

/**
 * Returns the first MIME type supported by the current browser.
 * @returns {string}
 */
function getSupportedMimeType() {
  for (const mimeType of PREFERRED_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      return mimeType;
    }
  }
  return ''; // Let the browser choose
}

export function useMediaRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [error, setError] = useState(null);
  const [mimeType, setMimeType] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);

  /**
   * Requests microphone permission and starts recording.
   * Audio is captured at 16kHz mono — optimal for Sarvam STT.
   */
  const startRecording = useCallback(async () => {
    setError(null);
    chunksRef.current = [];

    // Revoke previous Object URL to avoid memory leak
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioBlob(null);

    try {
      // Request microphone with constraints optimised for speech recognition
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,    // 16kHz — required for best Sarvam STT accuracy
          channelCount: 1,      // Mono
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;
      const selectedMimeType = getSupportedMimeType();
      setMimeType(selectedMimeType);

      const recorder = new MediaRecorder(stream, {
        ...(selectedMimeType && { mimeType: selectedMimeType }),
      });

      mediaRecorderRef.current = recorder;

      // Collect audio data chunks as they become available
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      // When recording stops, assemble the final audio blob
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: selectedMimeType || 'audio/wav',
        });

        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl(url);
        setIsRecording(false);

        // Stop all microphone tracks to release the hardware
        streamRef.current?.getTracks().forEach((track) => track.stop());
      };

      recorder.onerror = (event) => {
        setError(`Recording error: ${event.error?.message || 'Unknown error'}`);
        setIsRecording(false);
      };

      // Start recording — collect data every 250ms for low-latency streaming
      recorder.start(250);
      setIsRecording(true);
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setError(
          'Microphone access was denied. Please allow microphone access in your browser settings.'
        );
      } else if (err.name === 'NotFoundError') {
        setError('No microphone found. Please connect a microphone and try again.');
      } else {
        setError(`Could not start recording: ${err.message}`);
      }
      setIsRecording(false);
    }
  }, [audioUrl]);

  /**
   * Stops the active recording and triggers blob assembly.
   */
  const stopRecording = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
      // isRecording is set to false in the onstop handler
    }
  }, []);

  /**
   * Clears the current recording state.
   * Call this before starting a new recording for a new question.
   */
  const clearRecording = useCallback(() => {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setError(null);
    chunksRef.current = [];
  }, [audioUrl]);

  return {
    isRecording,
    startRecording,
    stopRecording,
    clearRecording,
    audioBlob,
    audioUrl,
    error,
    mimeType,
  };
}
