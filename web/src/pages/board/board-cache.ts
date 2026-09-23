import type { BoardDetail, Card, Column } from '../../api/types';

/**
 * Pure transformations of a cached board: (board, ...args) => new board.
 *
 * Two callers share them:
 *   - CRUD actions apply the server's response to the cache after it succeeds;
 *   - drag and drop applies a move OPTIMISTICALLY, before the server answers.
 *
 * The second use is why the move rules below copy the server's exactly
 * (server/src/modules/cards/card.service.ts). If the client placed a dropped
 * card at a different index than the server does, the card would visibly jump
 * the moment the response arrived.
 *
 * Every function returns new objects and never mutates its input. TanStack
 * Query compares references to decide what re-renders; editing the cached
 * object in place would leave the screen showing stale data.
 */

type Board = BoardDetail;

/** Positions follow array order, dense 0..n-1 — the invariant the server keeps. */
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

// ── columns ────────────────────────────────────────────────────────────────

export function addColumn(board: Board, column: { id: string; title: string }): Board {
  return normalize({
    ...board,
    columns: [...board.columns, { id: column.id, title: column.title, position: 0, cards: [] }],
  });
}

export function renameColumn(board: Board, columnId: string, title: string): Board {
  return mapColumn(board, columnId, (column) => ({ ...column, title }));
}

/** Mirrors the server: the column goes, its cards with it, and the gap closes. */
export function removeColumn(board: Board, columnId: string): Board {
  return normalize({ ...board, columns: board.columns.filter((c) => c.id !== columnId) });
}

/**
 * Same clamp as the server's moveColumn: an index past the end lands last.
 * Unknown ids leave the board untouched rather than throwing — a drop can race
 * with a delete arriving from elsewhere.
 */
export function moveColumn(board: Board, columnId: string, toIndex: number): Board {
  const from = board.columns.findIndex((c) => c.id === columnId);
  if (from === -1) return board;

  const columns = [...board.columns];
  const [moved] = columns.splice(from, 1);
  columns.splice(Math.min(Math.max(toIndex, 0), columns.length), 0, moved!);
  return normalize({ ...board, columns });
}

// ── cards ──────────────────────────────────────────────────────────────────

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

/**
 * Moves a card to `toIndex` in `toColumnId`, with the server's clamping:
 * the card is taken out first, then the index is clamped against the list it
 * lands in. Within one column that caps it at n-1 (the card already occupied a
 * slot); arriving from another column it may land at n, i.e. appended.
 */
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

/**
 * Reorders the cached columns to match `orderedIds`.
 *
 * The column move endpoint answers with the board's columns but WITHOUT their
 * cards, so only the order is taken from it — merging the payload wholesale
 * would wipe every card from the cache.
 */
export function applyColumnOrder(board: Board, orderedIds: string[]): Board {
  const rank = new Map(orderedIds.map((id, index) => [id, index]));
  const columns = [...board.columns].sort(
    (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
  );
  return normalize({ ...board, columns });
}

/**
 * Overwrites the given columns with the server's authoritative version (the
 * move endpoint returns every column it touched). Columns not in the list keep
 * their cached state.
 */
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
