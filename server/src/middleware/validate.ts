import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

/**
 * Validates `req.body` at the route boundary and REPLACES it with the parsed
 * result. That matters: Zod does not only check, it also coerces and strips.
 * After this middleware the body contains exactly the declared fields — an
 * attacker cannot smuggle `{ role: "OWNER" }` into a create call, because
 * unknown keys are dropped rather than passed along.
 *
 * On failure it hands the ZodError to `next()`, and the central error handler
 * turns it into a 400 with per-field details. Validation logic therefore lives
 * in exactly one place, not in every controller.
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

/**
 * Same idea for URL parameters. This one only checks and never rewrites
 * `req.params` — an id is validated, not transformed — so a malformed id is
 * rejected as a 400 before it can reach the database as a failed query.
 */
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
