/**
 * src/pages/CompletePage.jsx
 *
 * Shown after all 10 PSS-10 questions are answered.
 * Thanks the participant and links back to language selection.
 */

import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const CONTENT = {
  en: {
    heading: 'Assessment Complete',
    message: 'Thank you for completing the assessment.',
    link: 'Return to home',
  },
  hi: {
    heading: 'Mulyankan Poora Hua',
    message: 'Mulyankan poora karne ke liye dhanyawad.',
    link: 'Ghar wapas jaiye',
  },
};

export function CompletePage() {
  const { language } = useAuth();
  const lang = language || 'en';
  const c = CONTENT[lang] || CONTENT.en;

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5">
      <div className="bg-white rounded-2xl shadow-lg p-10 w-full max-w-md text-center">
        {/* Success icon */}
        <div
          className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6"
          aria-hidden="true"
        >
          <span className="text-green-600 text-4xl font-bold">✓</span>
        </div>

        <h1 className="text-2xl font-bold text-gray-900 mb-3">{c.heading}</h1>
        <p className="text-gray-500 text-base mb-8 leading-relaxed">{c.message}</p>

        <Link
          to="/language-select"
          className="inline-block bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-8 py-3 rounded-xl transition-colors no-underline text-sm"
        >
          {c.link}
        </Link>
      </div>
    </div>
  );
}
