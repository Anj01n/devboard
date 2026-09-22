import { Navigate, Outlet, useLocation } from 'react-router';
import { FullPageStatus } from '../components/FullPageStatus';
import { useAuth } from './useAuth';

/**
 * Pages that need a session. While the session is still being restored, it
 * waits instead of redirecting — otherwise a reload of /boards/123 would bounce
 * a signed-in user to the login page and lose where they were.
 */
export function ProtectedRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return <FullPageStatus label="Restoring your session…" />;

  if (auth.status === 'unauthenticated') {
    // Remember the destination so login can send the user back to it.
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <Outlet />;
}

/** Only a same-app path counts: "//evil.com" would be a protocol-relative URL. */
function safeReturnPath(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/';
}

/**
 * Login and register. A signed-in user is sent on — back to the page that
 * required the login, if there was one. No page calls navigate() after a
 * successful login: the auth state changes and this guard does the redirect.
 */
export function PublicOnlyRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return <FullPageStatus label="Loading…" />;
  if (auth.status === 'authenticated') {
    return <Navigate to={safeReturnPath(location.state)} replace />;
  }

  return <Outlet />;
}
