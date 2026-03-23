/**
 * src/pages/LanguageSelectionPage.jsx
 *
 * Language selection screen shown after login.
 * Also accessible mid-assessment to switch languages.
 *
 * Displays all SUPPORTED_LANGUAGES as selectable cards.
 * On selection, updates the language in AuthContext (persisted to localStorage)
 * and navigates to the assessment page.
 *
 * The component is designed to be extendable — adding a new language
 * only requires adding an entry to src/constants/languages.js.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { SUPPORTED_LANGUAGES } from '../constants/languages';

export function LanguageSelectionPage() {
  const { language: currentLanguage, setLanguage, user } = useAuth();
  const navigate = useNavigate();

  const [selected, setSelected] = useState(currentLanguage);

  function handleSelect(langCode) {
    setSelected(langCode);
  }

  function handleConfirm() {
    setLanguage(selected);
    navigate('/assessment');
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Select Language</h1>
          {user && (
            <p className="text-gray-600 text-base mb-1">Welcome, {user.name}</p>
          )}
          <p className="text-gray-400 text-sm">भाषा चुनें / Choose your language</p>
        </div>

        {/* Language cards */}
        <div
          className="grid grid-cols-2 gap-4 mb-8"
          role="radiogroup"
          aria-label="Language selection"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              role="radio"
              aria-checked={selected === lang.code}
              onClick={() => handleSelect(lang.code)}
              className={`relative flex flex-col items-center gap-2 p-6 rounded-2xl border-2 cursor-pointer transition-all duration-200 bg-white ${
                selected === lang.code
                  ? 'border-indigo-500 bg-indigo-50 shadow-md shadow-indigo-100'
                  : 'border-gray-200 hover:border-indigo-300 hover:shadow-sm'
              }`}
            >
              <span className="text-4xl leading-none" aria-hidden="true">{lang.flag}</span>
              <span className="text-base font-semibold text-gray-900">{lang.label}</span>
              <span className="text-sm text-gray-500">{lang.nativeLabel}</span>
              {selected === lang.code && (
                <span
                  className="absolute top-2.5 right-2.5 w-5 h-5 bg-indigo-600 text-white rounded-full flex items-center justify-center text-xs font-bold"
                  aria-hidden="true"
                >
                  ✓
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Confirm button */}
        <button
          onClick={handleConfirm}
          disabled={!selected}
          aria-label={`Continue in ${SUPPORTED_LANGUAGES.find(l => l.code === selected)?.label}`}
          className={`w-full py-3.5 text-base font-semibold rounded-full border-none transition-all ${
            selected
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer shadow-lg shadow-indigo-200'
              : 'bg-gray-200 text-gray-400 cursor-not-allowed'
          }`}
        >
          Continue →
        </button>

        {/* Mid-assessment note */}
        <p className="text-center text-xs text-gray-400 mt-4">
          You can change the language at any point during the assessment.
        </p>
      </div>
    </div>
  );
}
