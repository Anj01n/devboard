import type { BoardDetail, Card, Column } from '../../api/types';

/**
 * Pure (board, ...args) => new board functions, used for server responses,
 * optimistic drags and realtime events alike. The move rules mirror
 * card.service.ts exactly, or a dropped card would jump when the server
 * answers. Never mutate: TanStack Query re-renders on reference changes.
 */

type Board = BoardDetail;

/** Positions follow array order, 0..n-1, as on the server. */
export function normalize(board: Board): Board {
  return {
    ...board,
    columns: board.columns.map((column, i) => ({
      ...column,
      position: i,
      cards: column.cards.map((card, j) => (card.position === j ? card : { ...card, position: j })),
    })),
  };
}

const mapColumn = (board: Board, columnId: string, fn: (column: Column) => Column): Board => ({
  ...board,
  columns: board.columns.map((column) => (column.id === columnId ? fn(column) : column)),
});

export function findCard(board: Board, cardId: string) {
  for (const column of board.columns) {
    const index = column.cards.findIndex((card) => card.id === cardId);
    if (index !== -1) return { column, card: column.cards[index]!, index };
  }
  return null;
}

export function addColumn(board: Board, column: { id: string; title: string }): Board {
  return normalize({
    ...board,
    columns: [...board.columns, { id: column.id, title: column.title, position: 0, cards: [] }],
  });
}

export function renameColumn(board: Board, columnId: string, title: string): Board {
  return mapColumn(board, columnId, (column) => ({ ...column, title }));
}

export function removeColumn(board: Board, columnId: string): Board {
  return normalize({ ...board, columns: board.columns.filter((c) => c.id !== columnId) });
}

/** Unknown ids are a no-op, not an error: a drop can race a delete from someone else. */
export function moveColumn(board: Board, columnId: string, toIndex: number): Board {
  const from = board.columns.findIndex((c) => c.id === columnId);
  if (from === -1) return board;

  const columns = [...board.columns];
  const [moved] = columns.splice(from, 1);
  columns.splice(Math.min(Math.max(toIndex, 0), columns.length), 0, moved!);
  return normalize({ ...board, columns });
}

export function addCard(board: Board, columnId: string, card: Card): Board {
  return normalize(mapColumn(board, columnId, (c) => ({ ...c, cards: [...c.cards, card] })));
}

export function updateCard(board: Board, card: Pick<Card, 'id'> & Partial<Card>): Board {
  const found = findCard(board, card.id);
  if (!found) return board;
  return mapColumn(board, found.column.id, (column) => ({
    ...column,
    cards: column.cards.map((c) =>
      c.id === card.id ? { ...c, ...card, position: c.position } : c,
    ),
  }));
}

export function removeCard(board: Board, cardId: string): Board {
  const found = findCard(board, cardId);
  if (!found) return board;
  return normalize(
    mapColumn(board, found.column.id, (column) => ({
      ...column,
      cards: column.cards.filter((c) => c.id !== cardId),
    })),
  );
}

/** The card is taken out before the index is clamped, exactly as the server does. */
export function moveCard(board: Board, cardId: string, toColumnId: string, toIndex: number): Board {
  const found = findCard(board, cardId);
  const target = board.columns.find((c) => c.id === toColumnId);
  if (!found || !target) return board;

  const withoutCard = board.columns.map((column) =>
    column.id === found.column.id
      ? { ...column, cards: column.cards.filter((c) => c.id !== cardId) }
      : column,
  );

  const columns = withoutCard.map((column) => {
    if (column.id !== toColumnId) return column;
    const cards = [...column.cards];
    cards.splice(Math.min(Math.max(toIndex, 0), cards.length), 0, found.card);
    return { ...column, cards };
  });

  return normalize({ ...board, columns });
}

/** Only the order: column move responses carry no cards, so merging them would wipe the cache. */
export function applyColumnOrder(board: Board, orderedIds: string[]): Board {
  const rank = new Map(orderedIds.map((id, index) => [id, index]));
  const columns = [...board.columns].sort(
    (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
  );
  return normalize({ ...board, columns });
}

/** Columns not in `columns` keep their cached state. */
export function replaceColumns(board: Board, columns: Column[]): Board {
  const byId = new Map(columns.map((c) => [c.id, c]));
  return normalize({
    ...board,
    columns: board.columns.map((column) => {
      const fresh = byId.get(column.id);
      if (!fresh) return column;
      return {
        ...column,
        title: fresh.title,
        cards: fresh.cards.map(({ id, title, description, position }) => ({
          id,
          title,
          description,
          position,
        })),
      };
    }),
  });
}
