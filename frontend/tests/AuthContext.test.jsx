/**
 * tests/AuthContext.test.jsx
 *
 * Tests for the AuthContext provider and useAuth hook.
 * API calls are mocked to isolate context logic.
 *
 * Test coverage:
 *   - Initial state is unauthenticated
 *   - login() stores token and sets user
 *   - register() stores token and returns uid
 *   - logout() clears state and localStorage
 *   - setLanguage() updates language and persists to localStorage
 *   - Session restoration from localStorage on mount
 */

import { render, screen, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthProvider, useAuth } from '../src/context/AuthContext';

vi.mock('../src/services/api', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getMe: vi.fn(),
}));

import * as api from '../src/services/api';

function TestConsumer({ onRender }) {
  const auth = useAuth();
  onRender(auth);
  return <div data-testid="consumer">rendered</div>;
}

function renderWithAuth(onRender) {
  return render(
    <AuthProvider>
      <TestConsumer onRender={onRender} />
    </AuthProvider>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    api.getMe.mockRejectedValue(new Error('No token'));
  });

  it('starts unauthenticated with isLoading false', async () => {
    let capturedAuth;
    renderWithAuth((auth) => { capturedAuth = auth; });

    await waitFor(() => {
      expect(capturedAuth.isLoading).toBe(false);
    });

    expect(capturedAuth.isAuthenticated).toBe(false);
    expect(capturedAuth.user).toBeNull();
    expect(capturedAuth.token).toBeNull();
  });

  it('login() stores user id and role in auth state', async () => {
    api.login.mockResolvedValueOnce({
      id: 'admin-1',
      uid: 'SAMTA-ADMIN',
      name: 'Admin User',
      role: 'admin',
      token: 'jwt-token-123',
    });

    let capturedAuth;
    renderWithAuth((auth) => { capturedAuth = auth; });

    await waitFor(() => expect(capturedAuth.isLoading).toBe(false));

    await act(async () => {
      await capturedAuth.login('SAMTA-ADMIN', 'password123');
    });

    expect(capturedAuth.isAuthenticated).toBe(true);
    expect(capturedAuth.user).toEqual({
      id: 'admin-1',
      uid: 'SAMTA-ADMIN',
      name: 'Admin User',
      role: 'admin',
    });
    expect(localStorage.getItem('samta_token')).toBe('jwt-token-123');
  });

  it('register() stores user id and role in auth state', async () => {
    api.register.mockResolvedValueOnce({
      id: 'user-2',
      uid: 'SAMTA-NEW1',
      name: 'New User',
      role: 'user',
      token: 'new-jwt-token',
      message: 'Registration successful',
    });

    let capturedAuth;
    renderWithAuth((auth) => { capturedAuth = auth; });

    await waitFor(() => expect(capturedAuth.isLoading).toBe(false));

    let result;
    await act(async () => {
      result = await capturedAuth.register('New User', 'password123');
    });

    expect(result.uid).toBe('SAMTA-NEW1');
    expect(capturedAuth.isAuthenticated).toBe(true);
    expect(capturedAuth.user).toEqual({
      id: 'user-2',
      uid: 'SAMTA-NEW1',
      name: 'New User',
      role: 'user',
    });
    expect(localStorage.getItem('samta_token')).toBe('new-jwt-token');
  });

  it('logout() clears user, token, and localStorage', async () => {
    api.login.mockResolvedValueOnce({
      uid: 'SAMTA-TEST',
      name: 'Test',
      token: 'token-abc',
    });

    let capturedAuth;
    renderWithAuth((auth) => { capturedAuth = auth; });

    await waitFor(() => expect(capturedAuth.isLoading).toBe(false));

    await act(async () => {
      await capturedAuth.login('SAMTA-TEST', 'pass');
    });

    expect(capturedAuth.isAuthenticated).toBe(true);

    act(() => {
      capturedAuth.logout();
    });

    expect(capturedAuth.isAuthenticated).toBe(false);
    expect(capturedAuth.user).toBeNull();
    expect(localStorage.getItem('samta_token')).toBeNull();
  });

  it('setLanguage() updates language and persists to localStorage', async () => {
    let capturedAuth;
    renderWithAuth((auth) => { capturedAuth = auth; });

    await waitFor(() => expect(capturedAuth.isLoading).toBe(false));

    act(() => {
      capturedAuth.setLanguage('hi');
    });

    expect(capturedAuth.language).toBe('hi');
    expect(localStorage.getItem('samta_language')).toBe('hi');
  });

  it('restores session from localStorage on mount if token is valid', async () => {
    localStorage.setItem('samta_token', 'existing-token');
    localStorage.setItem('samta_language', 'hi');

    api.getMe.mockResolvedValueOnce({
      success: true,
      user: { id: 'uuid-1', uid: 'SAMTA-TEST', name: 'Returning User', role: 'user' },
    });

    let capturedAuth;
    renderWithAuth((auth) => { capturedAuth = auth; });

    await waitFor(() => {
      expect(capturedAuth.isLoading).toBe(false);
      expect(capturedAuth.isAuthenticated).toBe(true);
    });

    expect(capturedAuth.user).toEqual({
      id: 'uuid-1',
      uid: 'SAMTA-TEST',
      name: 'Returning User',
      role: 'user',
    });
    expect(capturedAuth.language).toBe('hi');
  });

  it('clears invalid token on session restoration failure', async () => {
    localStorage.setItem('samta_token', 'expired-token');
    api.getMe.mockRejectedValueOnce(new Error('Token expired'));
    let capturedAuth;
    renderWithAuth((auth) => { capturedAuth = auth; });

    await waitFor(() => expect(capturedAuth.isLoading).toBe(false));

    expect(capturedAuth.isAuthenticated).toBe(false);
    expect(localStorage.getItem('samta_token')).toBeNull();
  });
});
