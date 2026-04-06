import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import App from '../src/App';

vi.mock('../src/pages/AssessmentPage', () => ({
  AssessmentPage: () => <div>Assessment Page</div>,
}));

vi.mock('../src/pages/LanguageSelectionPage', () => ({
  LanguageSelectionPage: () => <div>Language Selection Page</div>,
}));

vi.mock('../src/pages/CompletePage', () => ({
  CompletePage: () => <div>Complete Page</div>,
}));

vi.mock('../src/services/api', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getMe: vi.fn(),
  adminListSessions: vi.fn(),
  adminGetSession: vi.fn(),
  adminExportCsv: vi.fn(),
}));

import * as api from '../src/services/api';

function renderAppAt(pathname) {
  window.history.pushState({}, '', pathname);
  return render(<App />);
}

describe('Admin route regression', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.history.pushState({}, '', '/admin');
    api.getMe.mockRejectedValue(new Error('No token'));
    api.adminListSessions.mockResolvedValue({
      sessions: [],
      pagination: { page: 1, totalPages: 1, total: 0 },
    });
  });

  it('keeps admins on /admin after login', async () => {
    api.login.mockResolvedValueOnce({
      id: 'admin-1',
      uid: 'SAMTA-ADMIN',
      name: 'Admin User',
      role: 'admin',
      token: 'jwt-token',
    });

    renderAppAt('/admin');

    const user = userEvent.setup();

    await screen.findByLabelText(/login id/i);
    await user.type(screen.getByLabelText(/login id/i), 'SAMTA-ADMIN');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /log in/i }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/admin');
      expect(screen.getByRole('heading', { name: /samta admin panel/i })).toBeInTheDocument();
      expect(screen.queryByText('Assessment Page')).not.toBeInTheDocument();
    });
  });
});
