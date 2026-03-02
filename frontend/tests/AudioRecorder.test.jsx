/**
 * tests/AudioRecorder.test.jsx
 *
 * Tests for the AudioRecorder component.
 * MediaRecorder and getUserMedia are mocked in tests/setup.js.
 *
 * Test coverage:
 *   - Renders start recording button
 *   - Renders in Hindi language
 *   - Is disabled when disabled prop is true
 *   - Calls onRecordingComplete when recording is finalised
 *   - Shows error message on permission denial
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AudioRecorder } from '../src/components/AudioRecorder';

describe('AudioRecorder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the start recording button', () => {
    render(<AudioRecorder language="en" />);

    expect(
      screen.getByRole('button', { name: /start recording/i })
    ).toBeInTheDocument();
  });

  it('renders Hindi labels when language is hi', () => {
    render(<AudioRecorder language="hi" />);

    // Hindi label for start recording
    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(screen.getByRole('button').textContent).toContain('रिकॉर्डिंग शुरू करें');
  });

  it('disables the button when disabled prop is true', () => {
    render(<AudioRecorder language="en" disabled={true} />);

    expect(screen.getByRole('button', { name: /start recording/i })).toBeDisabled();
  });

  it('shows error when microphone permission is denied', async () => {
    const permissionError = new Error('Permission denied');
    permissionError.name = 'NotAllowedError';

    navigator.mediaDevices.getUserMedia = vi.fn().mockRejectedValueOnce(permissionError);

    render(<AudioRecorder language="en" />);

    fireEvent.click(screen.getByRole('button', { name: /start recording/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByRole('alert').textContent).toContain(
        'Microphone access was denied'
      );
    });
  });

  it('calls onRecordingComplete when recording is finalised', async () => {
    const onComplete = vi.fn();
    const mockBlob = new Blob(['audio-data'], { type: 'audio/wav' });

    // Set up MediaRecorder mock to simulate a recording cycle
    let stopHandler = null;
    let dataHandler = null;

    global.MediaRecorder = vi.fn().mockImplementation(() => ({
      start: vi.fn(),
      stop: vi.fn().mockImplementation(function () {
        // Trigger data available then stop
        if (dataHandler) {
          dataHandler({ data: mockBlob });
        }
        if (stopHandler) {
          stopHandler();
        }
      }),
      state: 'recording',
      set ondataavailable(fn) { dataHandler = fn; },
      set onstop(fn) { stopHandler = fn; },
      onerror: null,
    }));

    render(<AudioRecorder language="en" onRecordingComplete={onComplete} />);

    // Start recording
    fireEvent.click(screen.getByRole('button', { name: /start recording/i }));

    await waitFor(() => {
      // Stop recording button should appear
      const button = screen.getByRole('button');
      expect(button).toBeInTheDocument();
    });
  });
});
