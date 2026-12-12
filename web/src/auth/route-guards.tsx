import { Navigate, Outlet, useLocation } from 'react-router';
import { FullPageStatus } from '../components/FullPageStatus';
import { useAuth } from './useAuth';

/** Waits while the session restores, or a reload would bounce a signed-in user to login. */
export function ProtectedRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return <FullPageStatus label="Restoring your session…" />;

  if (auth.status === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <Outlet />;
}

/** Only a same-app path counts: "//evil.com" would be a protocol-relative URL. */
function safeReturnPath(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/';
}

/** Pages never navigate after login themselves: the auth state changes and this guard redirects. */
export function PublicOnlyRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return <FullPageStatus label="Loading…" />;
  if (auth.status === 'authenticated') {
    // Only straight from the form: on a later Back to /login the board may be gone.
    if (auth.welcomeBoardId && location.pathname === '/register') {
      return <Navigate to={`/boards/${auth.welcomeBoardId}`} replace />;
    }
    return <Navigate to={safeReturnPath(location.state)} replace />;
  }

  return <Outlet />;
}
