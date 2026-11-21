/**
 * Fields the guards attach to the request.
 *
 * All optional on purpose: TypeScript cannot know whether a given route
 * actually ran a guard, and declaring them as non-optional would be a lie that
 * hides missing-guard bugs. Handlers read them through `getUserId()`,
 * `getBoardRole()` and `getBoardId()`, which turn "guard was not mounted" into
 * a loud error instead of `undefined` silently flowing into a query.
 */
declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth — the authenticated user. */
      userId?: string;
      /** Set by requireBoardMember — the caller's role on the board in the URL. */
      boardRole?: 'OWNER' | 'MEMBER';
      /**
       * The board a request ultimately belongs to, resolved by whichever access
       * guard ran: directly for /boards/:boardId, or through the relation chain
       * for /columns/:columnId and /cards/:cardId. Also the Socket.io room name.
       */
      boardId?: string;
      /** From X-Socket-Id: excluded from this request's broadcast. */
      socketId?: string;
    }
  }
}

export {};
