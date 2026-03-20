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
    <div className="complete-page">
      <div className="complete-card">
        <div className="complete-icon" aria-hidden="true">✓</div>
        <h1 className="complete-heading">{c.heading}</h1>
        <p className="complete-message">{c.message}</p>
        <Link to="/language-select" className="complete-link">
          {c.link}
        </Link>
      </div>
    </div>
  );
}
