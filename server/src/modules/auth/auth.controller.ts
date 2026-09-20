import type { Request, Response } from 'express';
import { getUserId } from '../../middleware/require-auth';
import type { TypedRequest } from '../../types/http';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './auth.cookie';
import type { LoginInput, RegisterInput } from './auth.schema';
import * as authService from './auth.service';

/**
 * Controllers stay thin on purpose: read the request, call the service, shape
 * the response. No business rules live here, which is what lets the service be
 * tested without Express at all.
 *
 * The body types are a claim that `validateBody(schema)` makes true at runtime
 * — see the route definitions.
 */

export async function register(req: TypedRequest<RegisterInput>, res: Response): Promise<void> {
  const result = await authService.register(req.body);
  setRefreshCookie(res, result.refreshToken);
  // 201 Created — the response body never contains the refresh token itself.
  res.status(201).json({ user: result.user, accessToken: result.accessToken });
}

export async function login(req: TypedRequest<LoginInput>, res: Response): Promise<void> {
  const result = await authService.login(req.body);
  setRefreshCookie(res, result.refreshToken);
  res.json({ user: result.user, accessToken: result.accessToken });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  // Read from the cookie only. Accepting the token from the body as well would
  // hand XSS a way to use a credential it is not supposed to be able to reach.
  const result = await authService.refresh(readRefreshCookie(req));
  setRefreshCookie(res, result.refreshToken);
  res.json({ user: result.user, accessToken: result.accessToken });
}

export async function logout(req: Request, res: Response): Promise<void> {
  await authService.logout(readRefreshCookie(req));
  clearRefreshCookie(res);
  // 204: nothing to say, and nothing that would reveal whether the token was
  // known to us in the first place.
  res.status(204).send();
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await authService.getCurrentUser(getUserId(req));
  res.json({ user });
}
