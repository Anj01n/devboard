import { apiFetch } from './client';
import type { Card, Column } from './types';

type CardResponse = { card: Card & { columnId: string } };

export interface CardPatch {
  title?: string;
  /** `null` clears the description; omitting it leaves it unchanged. */
  description?: string | null;
}

export const cardsApi = {
  create: async (columnId: string, input: { title: string; description?: string }) =>
    (
      await apiFetch<CardResponse>(`/api/columns/${columnId}/cards`, {
        method: 'POST',
        body: input,
      })
    ).card,

  update: async (cardId: string, patch: CardPatch) =>
    (await apiFetch<CardResponse>(`/api/cards/${cardId}`, { method: 'PATCH', body: patch })).card,

  remove: (cardId: string) => apiFetch<void>(`/api/cards/${cardId}`, { method: 'DELETE' }),

  /**
   * Moves a card to `position` in `columnId`. Returns the authoritative state
   * of every column the move touched (one, or two when crossing columns).
   */
  move: async (cardId: string, columnId: string, position: number) =>
    (
      await apiFetch<{ columns: Column[] }>(`/api/cards/${cardId}/move`, {
        method: 'PATCH',
        body: { columnId, position },
      })
    ).columns,
};
