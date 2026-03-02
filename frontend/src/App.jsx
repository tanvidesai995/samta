/**
 * src/App.jsx
 *
 * Root application component with React Router v6 route definitions.
 *
 * Route structure:
 *   /login              — Login/Register page (public)
 *   /language-select    — Language selection (protected)
 *   /assessment         — Assessment flow placeholder (protected, Milestone 2)
 *   /                   — Redirect to /login or /language-select based on auth state
 */

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { LanguageSelectionPage } from './pages/LanguageSelectionPage';

/**
 * Smart root redirect — sends authenticated users to language-select,
 * unauthenticated users to login.
 */
function RootRedirect() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return null;

  return isAuthenticated
    ? <Navigate to="/language-select" replace />
    : <Navigate to="/login" replace />;
}

/**
 * Assessment placeholder — Milestone 2 will replace this with the full flow.
 */
function AssessmentPlaceholder() {
  const { language, user, logout } = useAuth();
  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'system-ui, sans-serif',
      gap: '12px',
    }}>
      <h2>Assessment — Coming in Milestone 2</h2>
      <p>User: {user?.name} ({user?.uid})</p>
      <p>Language: {language}</p>
      <button onClick={logout} style={{ padding: '8px 16px', cursor: 'pointer' }}>
        Logout
      </button>
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/login" element={<LoginPage />} />

      {/* Protected routes */}
      <Route
        path="/language-select"
        element={
          <ProtectedRoute>
            <LanguageSelectionPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/assessment"
        element={
          <ProtectedRoute>
            <AssessmentPlaceholder />
          </ProtectedRoute>
        }
      />

      {/* Catch-all — redirect to root handler */}
      <Route path="/" element={<RootRedirect />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
