import { apiFetch } from './client';

/** A column as the column endpoints return it — without its cards. */
export interface ColumnSummary {
  id: string;
  boardId: string;
  title: string;
  position: number;
}

type ColumnResponse = { column: ColumnSummary };

export const columnsApi = {
  create: async (boardId: string, title: string) =>
    (
      await apiFetch<ColumnResponse>(`/api/boards/${boardId}/columns`, {
        method: 'POST',
        body: { title },
      })
    ).column,

  rename: async (columnId: string, title: string) =>
    (
      await apiFetch<ColumnResponse>(`/api/columns/${columnId}`, {
        method: 'PATCH',
        body: { title },
      })
    ).column,

  remove: (columnId: string) => apiFetch<void>(`/api/columns/${columnId}`, { method: 'DELETE' }),

  /** Returns every column of the board in its new order. */
  move: async (columnId: string, position: number) =>
    (
      await apiFetch<{ columns: ColumnSummary[] }>(`/api/columns/${columnId}/move`, {
        method: 'PATCH',
        body: { position },
      })
    ).columns,
};
