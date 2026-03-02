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
    // Milestone 2: navigate to /assessment
    // For now, navigate to a placeholder route
    navigate('/assessment');
  }

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <h1 style={styles.title}>Select Language</h1>
          <p style={styles.subtitle}>
            {user ? `Welcome, ${user.name}` : 'Choose your preferred language for the assessment'}
          </p>
          <p style={styles.subtitleSecondary}>
            भाषा चुनें / Choose language
          </p>
        </div>

        {/* Language cards */}
        <div
          style={styles.languageGrid}
          role="radiogroup"
          aria-label="Language selection"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              role="radio"
              aria-checked={selected === lang.code}
              onClick={() => handleSelect(lang.code)}
              style={{
                ...styles.languageCard,
                ...(selected === lang.code ? styles.languageCardSelected : {}),
              }}
            >
              <span style={styles.flag} aria-hidden="true">{lang.flag}</span>
              <span style={styles.langLabel}>{lang.label}</span>
              <span style={styles.langNative}>{lang.nativeLabel}</span>
              {selected === lang.code && (
                <span style={styles.checkmark} aria-hidden="true">✓</span>
              )}
            </button>
          ))}
        </div>

        {/* Confirm button */}
        <button
          onClick={handleConfirm}
          disabled={!selected}
          style={{
            ...styles.confirmButton,
            ...(!selected ? styles.confirmButtonDisabled : {}),
          }}
          aria-label={`Continue in ${SUPPORTED_LANGUAGES.find(l => l.code === selected)?.label}`}
        >
          Continue →
        </button>

        {/* Mid-assessment note */}
        <p style={styles.note}>
          You can change the language at any point during the assessment.
        </p>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F9FAFB',
    padding: '20px',
    fontFamily: 'system-ui, sans-serif',
  },
  container: {
    width: '100%',
    maxWidth: '480px',
    textAlign: 'center',
  },
  header: {
    marginBottom: '32px',
  },
  title: {
    fontSize: '28px',
    fontWeight: '700',
    color: '#111827',
    margin: '0 0 8px',
  },
  subtitle: {
    fontSize: '16px',
    color: '#374151',
    margin: '0 0 4px',
  },
  subtitleSecondary: {
    fontSize: '14px',
    color: '#6B7280',
    margin: 0,
  },
  languageGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '16px',
    marginBottom: '32px',
  },
  languageCard: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
    padding: '24px 16px',
    borderRadius: '12px',
    border: '2px solid #E5E7EB',
    cursor: 'pointer',
    backgroundColor: 'white',
    transition: 'all 0.2s',
    position: 'relative',
    boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
  },
  languageCardSelected: {
    border: '2px solid #4F46E5',
    backgroundColor: '#EEF2FF',
    boxShadow: '0 4px 12px rgba(79,70,229,0.15)',
  },
  flag: {
    fontSize: '36px',
    lineHeight: '1',
  },
  langLabel: {
    fontSize: '16px',
    fontWeight: '600',
    color: '#111827',
  },
  langNative: {
    fontSize: '14px',
    color: '#6B7280',
  },
  checkmark: {
    position: 'absolute',
    top: '8px',
    right: '8px',
    color: '#4F46E5',
    fontSize: '18px',
    fontWeight: '700',
  },
  confirmButton: {
    padding: '14px 48px',
    fontSize: '17px',
    fontWeight: '600',
    borderRadius: '50px',
    border: 'none',
    cursor: 'pointer',
    backgroundColor: '#4F46E5',
    color: 'white',
    marginBottom: '16px',
    boxShadow: '0 4px 12px rgba(79,70,229,0.3)',
  },
  confirmButtonDisabled: {
    backgroundColor: '#D1D5DB',
    boxShadow: 'none',
    cursor: 'not-allowed',
  },
  note: {
    fontSize: '13px',
    color: '#9CA3AF',
    margin: 0,
  },
};
