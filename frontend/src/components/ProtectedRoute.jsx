/**
 * src/components/ProtectedRoute.jsx
 *
 * Wraps routes that require authentication.
 * Redirects unauthenticated users to the login page.
 * Shows a loading state while the session is being restored.
 */

import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * @param {Object} props
 * @param {React.ReactNode} props.children - The protected route content
 * @param {string} [props.redirectTo='/login'] - Where to redirect if not authenticated
 */
export function ProtectedRoute({ children, redirectTo = '/login' }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Show a minimal loading state while session restoration is in progress
  // to avoid a flash of the login page for returning users
  if (isLoading) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        fontFamily: 'sans-serif',
        color: '#666',
      }}>
        Loading...
      </div>
    );
  }

  if (!isAuthenticated) {
    // Preserve the original URL so we can redirect back after login
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  return children;
}
