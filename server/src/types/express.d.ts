/**
 * `requireAuth` attaches the authenticated user's id to the request, so the
 * Express type has to know the field exists.
 *
 * It stays OPTIONAL on purpose: TypeScript cannot know whether a given route
 * actually ran the guard, and declaring it as a plain `string` would be a lie
 * that hides missing-guard bugs. Controllers read it through `getUserId()`,
 * which turns "guard was not mounted" into a loud error instead of `undefined`
 * silently flowing into a database query.
 */
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export {};
