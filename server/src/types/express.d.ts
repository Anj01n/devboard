/**
 * Set by the guards. Optional because TypeScript cannot know whether a route
 * ran a guard; handlers read them through getUserId() and friends, which throw
 * instead of returning undefined.
 */
declare global {
  namespace Express {
    interface Request {
      userId?: string;
      boardRole?: 'OWNER' | 'MEMBER';
      /** Resolved by whichever access guard ran, including via column or card. */
      boardId?: string;
      /** From X-Socket-Id: excluded from this request's broadcast. */
      socketId?: string;
    }
  }
}

export {};
