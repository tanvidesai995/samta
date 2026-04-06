export const WAV_MIME_TYPES = ['audio/wav', 'audio/wave', 'audio/x-wav'];

// Chrome/Firefox don't support WAV natively; fall back to webm so recording works
const FALLBACK_MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];

export function getSupportedRecorderMimeType() {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) {
    return '';
  }

  for (const mimeType of [...WAV_MIME_TYPES, ...FALLBACK_MIME_TYPES]) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      return mimeType;
    }
  }

  return '';
}
