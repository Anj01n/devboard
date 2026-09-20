/**
 * Fields the guards attach to the request.
 *
 * Both stay OPTIONAL on purpose: TypeScript cannot know whether a given route
 * actually ran a guard, and declaring them as non-optional would be a lie that
 * hides missing-guard bugs. Controllers read them through `getUserId()` and
 * `getBoardRole()`, which turn "guard was not mounted" into a loud error
 * instead of `undefined` silently flowing into a database query.
 */
declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth — the authenticated user. */
      userId?: string;
      /** Set by requireBoardMember — the caller's role on the board in the URL. */
      boardRole?: 'OWNER' | 'MEMBER';
    }
  }
}

export {};
