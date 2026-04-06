export const WAV_MIME_TYPES = ['audio/wav', 'audio/wave', 'audio/x-wav'];

<<<<<<< HEAD
// Chrome/Firefox don't support WAV natively; fall back to webm so recording works
const FALLBACK_MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];

=======
>>>>>>> review-findings-remediation
export function getSupportedRecorderMimeType() {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) {
    return '';
  }

<<<<<<< HEAD
  for (const mimeType of [...WAV_MIME_TYPES, ...FALLBACK_MIME_TYPES]) {
=======
  for (const mimeType of WAV_MIME_TYPES) {
>>>>>>> review-findings-remediation
    if (MediaRecorder.isTypeSupported(mimeType)) {
      return mimeType;
    }
  }

  return '';
}
