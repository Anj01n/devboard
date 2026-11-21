import type { Request } from 'express';

/** Express types params as `string | string[]`; ours are always single strings. */
export function readParam(req: Request, name: string): string | undefined {
  const value = req.params[name];
  return typeof value === 'string' ? value : undefined;
}

/** Throws on a missing param: that means a wiring mistake, not a query for `undefined`. */
export function requireParam(req: Request, name: string): string {
  const value = readParam(req, name);
  if (!value) {
    throw new Error(`requireParam('${name}') called on a route without that parameter`);
  }
  return value;
}

/** The board this request was authorized against, whichever access guard ran. */
export function getScopedBoardId(req: Request): string {
  if (!req.boardId) {
    throw new Error('getScopedBoardId() called on a route without an access guard');
  }
  return req.boardId;
}
