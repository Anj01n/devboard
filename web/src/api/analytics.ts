import { apiFetch } from './client';

export interface BoardAnalytics {
  doneColumn: { id: string; title: string } | null;
  summary: {
    totalCards: number;
    openCards: number;
    createdLast7Days: number;
    completedLast7Days: number;
    activeMembersLast7Days: number;
  };
  columns: Array<{ id: string; title: string; cardCount: number }>;
  daily: Array<{ day: string; created: number; completed: number }>;
  members: Array<{ userId: string | null; name: string; events: number }>;
}

export const analyticsApi = {
  get: async (boardId: string, signal?: AbortSignal) =>
    (await apiFetch<{ analytics: BoardAnalytics }>(`/api/boards/${boardId}/analytics`, { signal }))
      .analytics,
};
