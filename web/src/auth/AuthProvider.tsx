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

  // StrictMode runs this twice in dev; single-flight makes it one refresh, not a reuse alarm.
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
        // Unreachable server: the login page's own request will report it.
        if (active) setState({ status: 'unauthenticated', user: null });
      });
    return () => {
      active = false;
    };
  }, []);

  // The cache holds the previous user's boards; the next person must not see them.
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
    const { user, welcomeBoardId } = await authApi.register(input);
    setState({ status: 'authenticated', user, welcomeBoardId });
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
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
