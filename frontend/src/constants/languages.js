/**
 * src/constants/languages.js
 *
 * Supported languages for the Samta assessment platform.
 * Architecture is designed to allow adding new languages in future milestones
 * by adding entries to this array — no other changes needed in the UI layer.
 */

export const SUPPORTED_LANGUAGES = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    flag: '🇬🇧',
    sarvamCode: 'en-IN',  // BCP-47 code for Sarvam API
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिंदी',
    flag: '🇮🇳',
    sarvamCode: 'hi-IN',
  },
  // Future milestone additions:
  // { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', flag: '🇮🇳', sarvamCode: 'bn-IN' },
  // { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', flag: '🇮🇳', sarvamCode: 'ta-IN' },
];

/**
 * Returns the language object for a given code.
 * @param {string} code - e.g. 'en', 'hi'
 * @returns {Object|undefined}
 */
export function getLanguage(code) {
  return SUPPORTED_LANGUAGES.find((lang) => lang.code === code);
}

/** Default language if none is selected */
export const DEFAULT_LANGUAGE = 'en';
