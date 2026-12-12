import type { Request, Response } from 'express';
import { getUserId } from '../../middleware/require-auth';
import type { TypedRequest } from '../../types/http';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './auth.cookie';
import type { LoginInput, RegisterInput } from './auth.schema';
import * as authService from './auth.service';

export async function register(req: TypedRequest<RegisterInput>, res: Response): Promise<void> {
  const result = await authService.register(req.body);
  setRefreshCookie(res, result.refreshToken);
  res.status(201).json({
    user: result.user,
    accessToken: result.accessToken,
    welcomeBoardId: result.welcomeBoardId,
  });
}

export async function login(req: TypedRequest<LoginInput>, res: Response): Promise<void> {
  const result = await authService.login(req.body);
  setRefreshCookie(res, result.refreshToken);
  res.json({ user: result.user, accessToken: result.accessToken });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  // Cookie only: accepting it from the body would let XSS spend it.
  const result = await authService.refresh(readRefreshCookie(req));
  setRefreshCookie(res, result.refreshToken);
  res.json({ user: result.user, accessToken: result.accessToken });
}

export async function logout(req: Request, res: Response): Promise<void> {
  await authService.logout(readRefreshCookie(req));
  clearRefreshCookie(res);
  res.status(204).send();
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await authService.getCurrentUser(getUserId(req));
  res.json({ user });
}
