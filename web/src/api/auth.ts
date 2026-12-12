import { setAccessToken } from '../lib/access-token';
import { apiFetch } from './client';
import type { NewAccount, Session, User } from './types';

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  name: string;
}

/** Every way of obtaining a session goes through here, so the token is never missed. */
function startSession<T extends Session>(session: T): T {
  setAccessToken(session.accessToken);
  return session;
}

export const authApi = {
  login: async (input: LoginInput) =>
    startSession(
      await apiFetch<Session>('/api/auth/login', {
        method: 'POST',
        body: input,
        skipAuthRetry: true,
      }),
    ),

  register: async (input: RegisterInput) =>
    startSession(
      await apiFetch<NewAccount>('/api/auth/register', {
        method: 'POST',
        body: input,
        skipAuthRetry: true,
      }),
    ),

  logout: () => apiFetch<void>('/api/auth/logout', { method: 'POST', skipAuthRetry: true }),

  me: async (signal?: AbortSignal) =>
    (await apiFetch<{ user: User }>('/api/auth/me', { signal })).user,
};
