export const WAV_MIME_TYPES = ['audio/wav', 'audio/wave', 'audio/x-wav'];

export function getSupportedRecorderMimeType() {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) {
    return '';
  }

  for (const mimeType of WAV_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      return mimeType;
    }
  }

  return '';
}
