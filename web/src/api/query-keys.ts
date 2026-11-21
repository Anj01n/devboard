/**
 * Every TanStack Query key in one place. Invalidation matches keys by prefix,
 * so a typo in a hand-written ['board', id] somewhere would silently leave a
 * stale cache behind — no error, just wrong data on screen.
 *
 * The hierarchy is deliberate: invalidating `boards.all` also hits every
 * `boards.detail(id)`, because the list and the details share that prefix.
 */
export const queryKeys = {
  me: ['me'] as const,
  boards: {
    all: ['boards'] as const,
    detail: (boardId: string) => ['boards', boardId] as const,
    /** Nested under detail, so a board resync refreshes its members too. */
    members: (boardId: string) => ['boards', boardId, 'members'] as const,
  },
};
