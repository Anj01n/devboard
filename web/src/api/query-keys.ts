/**
 * Keys match by prefix, so a typo in a hand-written key silently leaves stale
 * data. Invalidating `boards.all` also hits every detail and members key.
 */
export const queryKeys = {
  me: ['me'] as const,
  boards: {
    all: ['boards'] as const,
    detail: (boardId: string) => ['boards', boardId] as const,
    /** Nested under detail, so a board resync refreshes its members too. */
    members: (boardId: string) => ['boards', boardId, 'members'] as const,
    analytics: (boardId: string) => ['boards', boardId, 'analytics'] as const,
  },
};
