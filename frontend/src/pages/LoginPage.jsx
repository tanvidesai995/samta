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

  const redirectTo = location.state?.from?.pathname || '/language-select';

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [formData, setFormData] = useState({ name: '', uid: '', password: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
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
        setRegisteredUID(data.uid);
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

  // ─── Post-registration UID acknowledgement screen ──────────────────────────
  if (registeredUID) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5">
        <div className="bg-white rounded-2xl shadow-lg p-10 w-full max-w-md text-center">
          <div className="text-5xl mb-4" aria-hidden="true">✅</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Registration Successful</h1>
          <p className="text-gray-500 text-sm mb-6">
            Your unique login ID has been created. Please save it — you will need this to log in.
          </p>

          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-5 mb-4" aria-label="Your login ID">
            <p className="text-xs text-gray-500 mb-2 uppercase tracking-wide font-medium">Your Login ID</p>
            <p className="text-3xl font-bold font-mono text-indigo-700 tracking-widest mb-3">{registeredUID}</p>
            <button
              onClick={() => navigator.clipboard?.writeText(registeredUID)}
              className="text-xs px-4 py-1.5 rounded-md border border-indigo-200 text-indigo-600 hover:bg-indigo-100 transition-colors cursor-pointer bg-white"
              aria-label="Copy login ID to clipboard"
            >
              📋 Copy
            </button>
          </div>

          <p className="text-amber-600 text-xs mb-6 leading-relaxed">
            ⚠️ You cannot recover this ID if you lose it. Write it down or save it somewhere safe.
          </p>

          <button
            onClick={handleContinueAfterRegister}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 rounded-xl transition-colors cursor-pointer border-none text-base"
          >
            I've saved my ID — Continue
          </button>
        </div>
      </div>
    );
  }

  // ─── Login / Register form ─────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5">
      <div className="bg-white rounded-2xl shadow-lg p-10 w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-1">Samta</h1>
          <p className="text-gray-400 text-sm">Psychometric Assessment Platform</p>
        </div>

        {/* Mode toggle */}
        <div className="flex rounded-xl overflow-hidden border border-gray-200 mb-7" role="tablist">
          {['login', 'register'].map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => { setMode(m); setError(''); }}
              className={`flex-1 py-2.5 text-sm font-medium transition-colors cursor-pointer border-none ${
                mode === m
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-gray-500 hover:bg-gray-50'
              }`}
            >
              {m === 'login' ? 'Log In' : 'Register'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          {/* Name field (register only) */}
          {mode === 'register' && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="name" className="text-sm font-medium text-gray-700">Full Name</label>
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
                className="px-3 py-2.5 text-sm border border-gray-300 rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-shadow"
              />
            </div>
          )}

          {/* UID field (login only) */}
          {mode === 'login' && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="uid" className="text-sm font-medium text-gray-700">Login ID</label>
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
                className="px-3 py-2.5 text-sm border border-gray-300 rounded-lg w-full font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-shadow"
              />
            </div>
          )}

          {/* Password field */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-sm font-medium text-gray-700">Password</label>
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
              className="px-3 py-2.5 text-sm border border-gray-300 rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-shadow"
            />
          </div>

          {/* Error message */}
          {error && (
            <p role="alert" className="text-red-600 text-sm text-center m-0">{error}</p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className={`mt-1 py-3 text-base font-semibold rounded-xl border-none text-white transition-colors ${
              isSubmitting
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer'
            }`}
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
