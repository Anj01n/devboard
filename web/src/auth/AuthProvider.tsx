import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authApi, type LoginInput, type RegisterInput } from '../api/auth';
import { onSessionExpired, refreshSession } from '../api/client';
import { setAccessToken } from '../lib/access-token';
import { connectSocket, disconnectSocket } from '../lib/socket';
import { AuthContext, type AuthContextValue, type AuthState } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });

  /**
   * Restore the session on page load. The access token lived in memory and is
   * gone after a reload; the httpOnly refresh cookie is not.
   *
   * In development React StrictMode runs this effect twice. Both runs call
   * refreshSession() while the first request is still in flight, so single-
   * flight hands the second run the same promise — one request, not two. Two
   * would be fatal: the second would present an already-rotated cookie and the
   * server's reuse detection would sign the user out on every reload.
   */
  useEffect(() => {
    let active = true;
    refreshSession()
      .then((session) => {
        if (!active) return;
        setState(
          session
            ? { status: 'authenticated', user: session.user }
            : { status: 'unauthenticated', user: null },
        );
      })
      .catch(() => {
        // Server unreachable. We cannot confirm a session, so show the login
        // page; its own request will report the network error clearly.
        if (active) setState({ status: 'unauthenticated', user: null });
      });
    return () => {
      active = false;
    };
  }, []);

  /**
   * The API client reports a dead session (a refresh the server rejected). The
   * query cache is cleared too: it holds the previous user's boards, and they
   * must not be shown to whoever signs in next on this machine.
   */
  useEffect(
    () =>
      onSessionExpired(() => {
        queryClient.clear();
        setState({ status: 'unauthenticated', user: null });
      }),
    [queryClient],
  );

  // refreshSession is single-flight, so a socket reconnect and an API retry
  // share one refresh instead of racing the token rotation.
  useEffect(() => {
    if (state.status === 'authenticated') {
      connectSocket(async () => Boolean(await refreshSession()));
    } else if (state.status === 'unauthenticated') {
      disconnectSocket();
    }
  }, [state.status]);

  const login = useCallback(async (input: LoginInput) => {
    const session = await authApi.login(input);
    setState({ status: 'authenticated', user: session.user });
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const session = await authApi.register(input);
    setState({ status: 'authenticated', user: session.user });
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      // Even if the server call fails, this browser forgets the session.
      setAccessToken(null);
      queryClient.clear();
      setState({ status: 'unauthenticated', user: null });
    }
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, logout }),
    [state, login, register, logout],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
