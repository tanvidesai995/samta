/**
 * src/hooks/useMediaRecorder.js
 *
 * Custom React hook for recording audio via the MediaRecorder API.
 *
 * Captures audio using the browser's supported WAV recorder MIME type when available.
 * Shared MIME detection lives in src/utils/mediaRecorder.js.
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
import { getSupportedRecorderMimeType } from '../utils/mediaRecorder';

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

    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioBlob(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;
      const selectedMimeType = getSupportedRecorderMimeType();

      const recorder = new MediaRecorder(stream, {
        ...(selectedMimeType && { mimeType: selectedMimeType }),
      });

      mediaRecorderRef.current = recorder;
      setMimeType(selectedMimeType || recorder.mimeType || '');

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const actualMimeType = selectedMimeType || recorder.mimeType || 'audio/wav';
        const blob = new Blob(chunksRef.current, { type: actualMimeType });

        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl(url);
        setIsRecording(false);

        streamRef.current?.getTracks().forEach((track) => track.stop());
      };

      recorder.onerror = (event) => {
        setError(`Recording error: ${event.error?.message || 'Unknown error'}`);
        setIsRecording(false);
      };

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

  const stopRecording = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
  }, []);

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
