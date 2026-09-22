import { useContext } from 'react';
import { AuthContext, type AuthContextValue } from './auth-context';

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  // Same rule as the server's getUserId(): a wiring mistake fails loudly
  // instead of every consumer having to handle a null it can never meaningfully get.
  if (!value) throw new Error('useAuth() must be used inside <AuthProvider>');
  return value;
}
