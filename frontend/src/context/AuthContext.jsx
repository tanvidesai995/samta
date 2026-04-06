/**
 * src/context/AuthContext.jsx
 *
 * Global authentication state management using React Context.
 *
 * Provides:
 *   - user: current authenticated user ({ id, uid, name, role }) or null
 *   - token: JWT string or null
 *   - language: current assessment language ('en' | 'hi')
 *   - isLoading: true while restoring session from localStorage
 *   - login(uid, password): authenticate and store token
 *   - register(name, password): create account and store token
 *   - logout(): clear auth state
 *   - setLanguage(lang): update language (can be called mid-assessment)
 *
 * Token storage: localStorage under 'samta_token'.
 * On mount, the context attempts to restore the session by validating
 * the stored token with the /auth/me endpoint.
 */

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as api from '../services/api';
import { DEFAULT_LANGUAGE } from '../constants/languages';

const AuthContext = createContext(null);

function normalizeUser(userData) {
  return {
    id: userData.id,
    uid: userData.uid,
    name: userData.name,
    role: userData.role,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [language, setLanguageState] = useState(DEFAULT_LANGUAGE);
  const [isLoading, setIsLoading] = useState(true); // Loading until session is restored

  /**
   * On mount: restore session from localStorage.
   * Validates the stored token by calling /auth/me.
   * If the token is expired or invalid, clears storage silently.
   */
  useEffect(() => {
    async function restoreSession() {
      const storedToken = localStorage.getItem('samta_token');
      const storedLanguage = localStorage.getItem('samta_language');

      if (storedLanguage) {
        setLanguageState(storedLanguage);
      }

      if (storedToken) {
        try {
<<<<<<< HEAD
          const timeout = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('timeout')), 8000)
          );
          const data = await Promise.race([api.getMe(), timeout]);
          setUser(data.user);
          setToken(storedToken);
        } catch {
          // Token is invalid, expired, or server took too long — clean up
=======
          const data = await api.getMe();
          setUser(normalizeUser(data.user ?? data));
          setToken(storedToken);
        } catch {
          // Token is invalid or expired. Clean up.
>>>>>>> review-findings-remediation
          localStorage.removeItem('samta_token');
        }
      }

      setIsLoading(false);
    }

    restoreSession();
  }, []);

  /**
   * Persists auth state after successful login or register.
   */
  function persistAuth(userData, jwtToken) {
    setUser(normalizeUser(userData));
    setToken(jwtToken);
    localStorage.setItem('samta_token', jwtToken);
  }

  /**
   * Authenticate with UID + password.
   * @param {string} uid - SAMTA-XXXX format
   * @param {string} password
   */
  const loginUser = useCallback(async (uid, password) => {
    const data = await api.login({ uid, password });
    persistAuth(data.user ?? data, data.token);
    return data;
  }, []);

  /**
   * Register a new account.
   * @param {string} name
   * @param {string} password
   * @returns {Object} data including uid (user must save this)
   */
  const registerUser = useCallback(async (name, password) => {
    const data = await api.register({ name, password });
    persistAuth(data.user ?? data, data.token);
    return data;
  }, []);

  /**
   * Log out clears all auth state and localStorage.
   */
  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('samta_token');
    localStorage.removeItem('samta_language');
  }, []);

  /**
   * Update the active language.
   * Persisted to localStorage so it survives a page refresh.
   * Can be called at any point including mid-assessment (Milestone 2).
   *
   * @param {string} lang - 'en' | 'hi'
   */
  const setLanguage = useCallback((lang) => {
    setLanguageState(lang);
    localStorage.setItem('samta_language', lang);
  }, []);

  const value = {
    user,
    token,
    language,
    isLoading,
    isAuthenticated: !!user,
    login: loginUser,
    register: registerUser,
    logout,
    setLanguage,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Hook to consume the AuthContext.
 * Must be used within an <AuthProvider> tree.
 *
 * @returns {Object} AuthContext value
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
