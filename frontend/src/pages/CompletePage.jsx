/**
 * src/pages/CompletePage.jsx
 *
 * Shown after all 10 PSS-10 questions are answered.
 * Plays the pre-recorded complete.wav on mount.
 */

import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const CONTENT = {
  en: {
    heading: 'Thank you for taking the test!',
    message: 'Your responses have been recorded. Take care of yourself.',
    link: 'Return to home',
  },
  hi: {
    heading: 'Test lene ke liye shukriya!',
    message: 'Aapke jawab darj kar liye gaye hain. Apna khayal rakhein.',
    link: 'Ghar wapas jaiye',
  },
};

export function CompletePage() {
  const { language } = useAuth();
  const lang = language || 'en';
  const c = CONTENT[lang] || CONTENT.en;
  const audioRef = useRef(null);

  useEffect(() => {
    const audio = new Audio(`/audio/${lang}/complete.wav`);
    audioRef.current = audio;
    audio.play().catch(() => {});

    return () => {
      audio.pause();
      audio.src = '';
    };
  }, [lang]);

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6"
      style={{ background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)' }}
    >
      <div
        className="rounded-2xl p-10 w-full max-w-md text-center backdrop-blur-sm"
        style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)' }}
      >
        {/* Success icon */}
        <div
          className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
          style={{ background: 'rgba(124,58,237,0.25)', border: '2px solid rgba(167,139,250,0.5)' }}
          aria-hidden="true"
        >
          <span className="text-4xl font-bold" style={{ color: '#a78bfa' }}>✓</span>
        </div>

        <h1 className="text-2xl font-bold text-white mb-3">{c.heading}</h1>
        <p className="text-white/60 text-base mb-8 leading-relaxed">{c.message}</p>

        <Link
          to="/language-select"
          className="inline-block font-semibold px-8 py-3 rounded-xl transition-opacity no-underline text-sm text-white hover:opacity-90"
          style={{ background: 'linear-gradient(135deg, #7c3aed, #a78bfa)' }}
        >
          {c.link}
        </Link>
      </div>
    </div>
  );
}
