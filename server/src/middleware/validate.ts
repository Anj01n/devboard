import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

/**
 * Replaces the body with the parsed result. Zod strips unknown keys, so a
 * smuggled `{ role: "OWNER" }` never reaches a handler.
 */
export const validateBody =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(result.error);
      return;
    }
    req.body = result.data;
    next();
  };

export const validateParams =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(result.error);
      return;
    }
    next();
  };
