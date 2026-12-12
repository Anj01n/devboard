import { createContext } from 'react';
import type { LoginInput, RegisterInput } from '../api/auth';
import type { User } from '../api/types';

/**
 * Three states, not two. "loading" is the window right after a page load while
 * the session is being restored from the refresh cookie. Treating it as
 * "logged out" would flash the login page — and redirect away from the page
 * the user was on — for every signed-in user on every reload.
 */
export type AuthState =
  | { status: 'loading'; user: null }
  // welcomeBoardId is set only by a registration, until the next reload or login.
  | { status: 'authenticated'; user: User; welcomeBoardId?: string }
  | { status: 'unauthenticated'; user: null };

export type AuthContextValue = AuthState & {
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
