/**
 * tests/setup.js
 *
 * Global test setup for Vitest + React Testing Library.
 * Imported via vite.config.js setupFiles.
 */

import '@testing-library/jest-dom';

// Mock localStorage (jsdom provides it but we ensure it's clean between tests)
beforeEach(() => {
  localStorage.clear();
});

// Mock window.URL.createObjectURL — not available in jsdom
global.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
global.URL.revokeObjectURL = vi.fn();

// Mock navigator.mediaDevices — not available in jsdom
Object.defineProperty(global.navigator, 'mediaDevices', {
  value: {
    getUserMedia: vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    }),
  },
  writable: true,
});

// Mock MediaRecorder — not available in jsdom
global.MediaRecorder = vi.fn().mockImplementation(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  state: 'inactive',
  ondataavailable: null,
  onstop: null,
  onerror: null,
}));

global.MediaRecorder.isTypeSupported = vi.fn().mockReturnValue(true);
