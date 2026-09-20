import type { Request } from 'express';

/**
 * Express types a route parameter as `string | string[]`, because a pattern can
 * capture more than one value. Ours never do, but the type system cannot know
 * that — so the narrowing lives here once instead of being cast at every guard.
 */
export function readParam(req: Request, name: string): string | undefined {
  const value = req.params[name];
  return typeof value === 'string' ? value : undefined;
}

/**
 * Reads a parameter the route is known to define. Throws if it is missing —
 * that can only mean the handler was mounted on the wrong path, which should
 * fail loudly rather than turn into a query for `undefined`.
 */
export function requireParam(req: Request, name: string): string {
  const value = readParam(req, name);
  if (!value) {
    throw new Error(`requireParam('${name}') called on a route without that parameter`);
  }
  return value;
}
