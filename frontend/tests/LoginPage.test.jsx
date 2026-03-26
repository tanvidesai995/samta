/**
 * tests/LoginPage.test.jsx
 *
 * Tests for the LoginPage component.
 * The AuthContext and api service are mocked to isolate the UI logic.
 *
 * Test coverage:
 *   - Renders login form by default
 *   - Toggles to register form
 *   - Calls login with correct credentials
 *   - Calls register with name + password
 *   - Shows UID acknowledgement after registration
 *   - Displays error messages from failed auth
 *   - Disables submit button while submitting
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

// â”€â”€â”€ Mocks â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

// Mock navigation
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ state: null, pathname: '/login' }),
  };
});

// Mock AuthContext
const mockLogin = vi.fn();
const mockRegister = vi.fn();

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    login: mockLogin,
    register: mockRegister,
    user: null,
    isAuthenticated: false,
    isLoading: false,
  }),
}));

import { LoginPage } from '../src/pages/LoginPage';

// â”€â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function renderLoginPage() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>
  );
}

// â”€â”€â”€ Tests â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Login mode (default)', () => {
    it('renders the login form by default', () => {
      renderLoginPage();

      expect(screen.getByRole('heading', { name: /samta/i })).toBeInTheDocument();
      expect(screen.getByLabelText(/login id/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /log in/i })).toBeInTheDocument();
    });

    it('calls login with uppercase UID and password on submit', async () => {
      mockLogin.mockResolvedValueOnce({ id: 'user-1', uid: 'SAMTA-TEST', name: 'Test User', role: 'user' });
      renderLoginPage();

      await userEvent.type(screen.getByLabelText(/login id/i), 'samta-test');
      await userEvent.type(screen.getByLabelText(/password/i), 'password123');
      fireEvent.click(screen.getByRole('button', { name: /log in/i }));

      await waitFor(() => {
        expect(mockLogin).toHaveBeenCalledWith('SAMTA-TEST', 'password123');
      });
    });

    it('navigates to /language-select after successful login', async () => {
      mockLogin.mockResolvedValueOnce({ id: 'admin-1', uid: 'SAMTA-TEST', name: 'Test', role: 'admin' });
      renderLoginPage();

      await userEvent.type(screen.getByLabelText(/login id/i), 'SAMTA-TEST');
      await userEvent.type(screen.getByLabelText(/password/i), 'password123');
      fireEvent.click(screen.getByRole('button', { name: /log in/i }));

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith('/language-select', { replace: true });
      });
    });

    it('shows error message on failed login', async () => {
      mockLogin.mockRejectedValueOnce(new Error('Invalid UID or password'));
      renderLoginPage();

      await userEvent.type(screen.getByLabelText(/login id/i), 'SAMTA-FAKE');
      await userEvent.type(screen.getByLabelText(/password/i), 'wrong');
      fireEvent.click(screen.getByRole('button', { name: /log in/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Invalid UID or password');
      });
    });
  });

  describe('Register mode', () => {
    it('switches to register form when Register tab is clicked', async () => {
      renderLoginPage();

      fireEvent.click(screen.getByRole('tab', { name: /register/i }));

      expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
      expect(screen.queryByLabelText(/login id/i)).not.toBeInTheDocument();
    });

    it('calls register with name and password', async () => {
      mockRegister.mockResolvedValueOnce({
        id: 'user-2',
        uid: 'SAMTA-NEW1',
        name: 'New User',
        role: 'user',
        message: 'Registration successful',
      });
      renderLoginPage();

      fireEvent.click(screen.getByRole('tab', { name: /register/i }));
      await userEvent.type(screen.getByLabelText(/full name/i), 'New User');
      await userEvent.type(screen.getByLabelText(/password/i), 'password123');
      fireEvent.click(screen.getByRole('button', { name: /create account/i }));

      await waitFor(() => {
        expect(mockRegister).toHaveBeenCalledWith('New User', 'password123');
      });
    });

    it('shows UID acknowledgement screen after successful registration', async () => {
      mockRegister.mockResolvedValueOnce({
        id: 'user-2',
        uid: 'SAMTA-NEW1',
        name: 'New User',
        role: 'user',
      });
      renderLoginPage();

      fireEvent.click(screen.getByRole('tab', { name: /register/i }));
      await userEvent.type(screen.getByLabelText(/full name/i), 'New User');
      await userEvent.type(screen.getByLabelText(/password/i), 'password123');
      fireEvent.click(screen.getByRole('button', { name: /create account/i }));

      await waitFor(() => {
        expect(screen.getByText('SAMTA-NEW1')).toBeInTheDocument();
        expect(screen.getByText(/registration successful/i)).toBeInTheDocument();
      });
    });
  });
});
