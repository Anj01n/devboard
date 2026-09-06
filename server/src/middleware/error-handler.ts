import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { HttpError } from '../lib/http-error';

/** Anything that reaches the end of the middleware chain is a 404. */
export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    error: { code: 'not_found', message: `Route ${req.method} ${req.originalUrl} not found` },
  });
};

/**
 * Single place where every error becomes an HTTP response.
 *
 * Express 5 forwards rejected promises from async handlers here automatically,
 * so we no longer need the `asyncHandler`/try-catch wrapper that Express 4 required.
 * (Worth knowing: this is one of the headline changes in Express 5.)
 *
 * Express identifies an error handler by its arity — it MUST take 4 arguments,
 * even if `next` is unused.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'validation_error',
        message: 'Invalid request payload',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }

  // Unknown error: log it in full, but never leak internals to the client.
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: {
      code: 'internal_error',
      message: 'Internal server error',
      ...(env.NODE_ENV === 'development' && err instanceof Error ? { debug: err.message } : {}),
    },
  });
};
