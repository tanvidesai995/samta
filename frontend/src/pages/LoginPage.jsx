/**
 * src/pages/LoginPage.jsx
 *
 * Login and registration page.
 *
 * Supports two modes toggled by the user:
 *   - Login: enter UID (SAMTA-XXXX) + password
 *   - Register: enter name + password → receive UID
 *
 * On successful login/register, redirects to /language-select.
 * If the user was redirected here from a protected route,
 * they are sent back to their original destination after auth.
 */

import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Where to send the user after successful auth
  const redirectTo = location.state?.from?.pathname || '/language-select';

  // Toggle between login and register modes
  const [mode, setMode] = useState('login'); // 'login' | 'register'

  // Form state
  const [formData, setFormData] = useState({ name: '', uid: '', password: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  // Shown after registration — user must save their UID
  const [registeredUID, setRegisteredUID] = useState('');

  function handleChange(e) {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        await login(formData.uid.trim().toUpperCase(), formData.password);
        navigate(redirectTo, { replace: true });
      } else {
        const data = await register(formData.name.trim(), formData.password);
        // Show the UID — user MUST save it, it's their login identifier
        setRegisteredUID(data.uid);
        // Don't navigate yet; let user acknowledge/copy their UID
      }
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleContinueAfterRegister() {
    navigate(redirectTo, { replace: true });
  }

  // ─── Post-registration UID acknowledgement screen ───────────────────────────
  if (registeredUID) {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.successIcon} aria-hidden="true">✅</div>
          <h1 style={styles.title}>Registration Successful</h1>
          <p style={styles.subtitle}>
            Your unique login ID has been created. Please save it — you will
            need this to log in.
          </p>

          <div style={styles.uidDisplay} aria-label="Your login ID">
            <p style={styles.uidLabel}>Your Login ID</p>
            <p style={styles.uidValue}>{registeredUID}</p>
            <button
              onClick={() => navigator.clipboard?.writeText(registeredUID)}
              style={styles.copyButton}
              aria-label="Copy login ID to clipboard"
            >
              📋 Copy
            </button>
          </div>

          <p style={styles.uidWarning}>
            ⚠️ You cannot recover this ID if you lose it. Write it down or save
            it somewhere safe.
          </p>

          <button
            onClick={handleContinueAfterRegister}
            style={styles.button}
          >
            I've saved my ID — Continue
          </button>
        </div>
      </div>
    );
  }

  // ─── Login / Register form ────────────────────────────────────────────────────
  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <h1 style={styles.title}>Samta</h1>
        <p style={styles.subtitle}>Psychometric Assessment Platform</p>

        {/* Mode toggle */}
        <div style={styles.modeToggle} role="tablist">
          <button
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => { setMode('login'); setError(''); }}
            style={{
              ...styles.modeButton,
              ...(mode === 'login' ? styles.modeButtonActive : {}),
            }}
          >
            Log In
          </button>
          <button
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => { setMode('register'); setError(''); }}
            style={{
              ...styles.modeButton,
              ...(mode === 'register' ? styles.modeButtonActive : {}),
            }}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} style={styles.form} noValidate>
          {/* Name field (register only) */}
          {mode === 'register' && (
            <div style={styles.field}>
              <label htmlFor="name" style={styles.label}>Full Name</label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Enter your full name"
                value={formData.name}
                onChange={handleChange}
                required
                minLength={2}
                maxLength={100}
                style={styles.input}
              />
            </div>
          )}

          {/* UID field (login only) */}
          {mode === 'login' && (
            <div style={styles.field}>
              <label htmlFor="uid" style={styles.label}>Login ID</label>
              <input
                id="uid"
                name="uid"
                type="text"
                autoComplete="username"
                placeholder="SAMTA-XXXX"
                value={formData.uid}
                onChange={handleChange}
                required
                maxLength={10}
                style={{ ...styles.input, fontFamily: 'monospace', textTransform: 'uppercase' }}
              />
            </div>
          )}

          {/* Password field */}
          <div style={styles.field}>
            <label htmlFor="password" style={styles.label}>Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
              value={formData.password}
              onChange={handleChange}
              required
              minLength={6}
              style={styles.input}
            />
          </div>

          {/* Error message */}
          {error && (
            <p role="alert" style={styles.error}>{error}</p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              ...styles.button,
              ...(isSubmitting ? styles.buttonDisabled : {}),
            }}
          >
            {isSubmitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Log In'
              : 'Create Account'}
          </button>
        </form>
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
  card: {
    backgroundColor: 'white',
    borderRadius: '12px',
    boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
    padding: '40px',
    width: '100%',
    maxWidth: '420px',
    textAlign: 'center',
  },
  title: {
    fontSize: '28px',
    fontWeight: '700',
    color: '#111827',
    margin: '0 0 8px',
  },
  subtitle: {
    fontSize: '15px',
    color: '#6B7280',
    margin: '0 0 24px',
  },
  modeToggle: {
    display: 'flex',
    borderRadius: '8px',
    overflow: 'hidden',
    border: '1px solid #E5E7EB',
    marginBottom: '24px',
  },
  modeButton: {
    flex: 1,
    padding: '10px',
    border: 'none',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '500',
    backgroundColor: 'white',
    color: '#6B7280',
    transition: 'background-color 0.2s',
  },
  modeButtonActive: {
    backgroundColor: '#4F46E5',
    color: 'white',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    textAlign: 'left',
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  label: {
    fontSize: '14px',
    fontWeight: '500',
    color: '#374151',
  },
  input: {
    padding: '10px 14px',
    fontSize: '15px',
    borderRadius: '8px',
    border: '1px solid #D1D5DB',
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
  },
  error: {
    color: '#DC2626',
    fontSize: '14px',
    margin: 0,
    textAlign: 'center',
  },
  button: {
    padding: '12px',
    fontSize: '16px',
    fontWeight: '600',
    borderRadius: '8px',
    border: 'none',
    cursor: 'pointer',
    backgroundColor: '#4F46E5',
    color: 'white',
    marginTop: '8px',
  },
  buttonDisabled: {
    backgroundColor: '#9CA3AF',
    cursor: 'not-allowed',
  },
  successIcon: {
    fontSize: '48px',
    marginBottom: '16px',
  },
  uidDisplay: {
    backgroundColor: '#F3F4F6',
    borderRadius: '8px',
    padding: '20px',
    margin: '16px 0',
  },
  uidLabel: {
    fontSize: '13px',
    color: '#6B7280',
    margin: '0 0 8px',
  },
  uidValue: {
    fontSize: '28px',
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#111827',
    letterSpacing: '2px',
    margin: '0 0 12px',
  },
  copyButton: {
    fontSize: '13px',
    padding: '6px 14px',
    borderRadius: '6px',
    border: '1px solid #D1D5DB',
    cursor: 'pointer',
    backgroundColor: 'white',
  },
  uidWarning: {
    fontSize: '13px',
    color: '#D97706',
    margin: '0 0 16px',
    lineHeight: '1.5',
  },
};
