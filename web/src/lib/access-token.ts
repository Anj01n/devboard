/**
 * In memory only. localStorage would hand the token to any XSS payload and keep
 * it after the tab closes; a reload restores it from the httpOnly refresh cookie.
 */
let accessToken: string | null = null;

export const getAccessToken = (): string | null => accessToken;

export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};
