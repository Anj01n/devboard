import type { RequestHandler } from 'express';

/**
 * The caller's socket id, so a broadcast can skip the client that already
 * applied the change optimistically. Length-capped because it ends up in a
 * Socket.IO room expression.
 */
export const captureSocketId: RequestHandler = (req, _res, next) => {
  const header = req.headers['x-socket-id'];
  req.socketId =
    typeof header === 'string' && header.length > 0 && header.length <= 64 ? header : undefined;
  next();
};
