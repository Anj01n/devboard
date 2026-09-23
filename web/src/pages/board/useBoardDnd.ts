import {
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import { cardsApi } from '../../api/cards';
import { columnsApi } from '../../api/columns';
import { queryKeys } from '../../api/query-keys';
import type { BoardDetail } from '../../api/types';
import * as cache from './board-cache';

type DragType = 'card' | 'column' | 'column-body';

interface DragData {
  type: DragType;
  columnId?: string;
}

const dataOf = (value: { data: { current?: unknown } }): DragData | null =>
  (value.data.current as DragData | undefined) ?? null;

/**
 * Drag and drop state for one board.
 *
 * Three things have to line up while a card is in the air:
 *
 * 1. WHAT THE USER SEES. During a drag the board is rendered from a local
 *    draft (`dragBoard`), not from the query cache, so moving a card into
 *    another column can be shown before anything is sent anywhere.
 * 2. WHAT IS SENT. On drop the draft becomes the optimistic cache value and a
 *    request goes out. The index sent is the card's index in its final column
 *    — exactly the semantics of the server's `position`.
 * 3. WHAT THE SERVER SAYS. Its response replaces the affected columns, so any
 *    difference is corrected immediately rather than lingering until a refetch.
 */
export function useBoardDnd(board: BoardDetail) {
  const queryClient = useQueryClient();
  const key = queryKeys.boards.detail(board.id);

  const [dragBoard, setDragBoard] = useState<BoardDetail | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Where the dragged card started, to detect a drop that changed nothing. */
  const origin = useRef<{ columnId: string; index: number } | null>(null);
  /** How many moves are in flight; only the last one's response is applied. */
  const inFlight = useRef(0);

  const view = dragBoard ?? board;

  const sensors = useSensors(
    // A card is also a button that opens the card dialog. Requiring 5px of
    // movement keeps a plain click a click.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    // Space picks up, arrows move, Space drops, Escape cancels.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const settle = useCallback(() => {
    inFlight.current -= 1;
  }, []);

  const moveCardMutation = useMutation({
    // Serialises moves on this board. It matters for correctness, not only for
    // tidiness: each move's index is meant relative to the layout the previous
    // one produced, so the server must apply them in the order they were made.
    scope: { id: `board-move:${board.id}` },
    mutationFn: (input: { cardId: string; columnId: string; position: number }) =>
      cardsApi.move(input.cardId, input.columnId, input.position),
    onSuccess: (columns) => {
      // Skip while newer moves are queued: their optimistic state is fresher
      // than this response.
      if (inFlight.current === 1) {
        queryClient.setQueryData<BoardDetail>(key, (b) =>
          b ? cache.replaceColumns(b, columns) : b,
        );
      }
    },
    onError: (e: Error) => {
      setError(e.message);
      // Rolling back to a snapshot would be wrong if later moves succeeded —
      // ask the server what the board actually looks like now.
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onSettled: settle,
  });

  const moveColumnMutation = useMutation({
    scope: { id: `board-move:${board.id}` },
    mutationFn: (input: { columnId: string; position: number }) =>
      columnsApi.move(input.columnId, input.position),
    onSuccess: (columns) => {
      if (inFlight.current === 1) {
        queryClient.setQueryData<BoardDetail>(key, (b) =>
          b
            ? cache.applyColumnOrder(
                b,
                columns.map((c) => c.id),
              )
            : b,
        );
      }
    },
    onError: (e: Error) => {
      setError(e.message);
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onSettled: settle,
  });

  const commit = useCallback(
    (next: BoardDetail, send: () => void) => {
      // A refetch that is already on its way would otherwise land after the
      // optimistic write and put the card back where it was.
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, next);
      inFlight.current += 1;
      setError(null);
      send();
    },
    [queryClient, key],
  );

  const onDragStart = useCallback(
    (event: DragStartEvent) => {
      const id = String(event.active.id);
      setActiveId(id);
      setDragBoard(board);
      const found = cache.findCard(board, id);
      origin.current = found ? { columnId: found.column.id, index: found.index } : null;
    },
    [board],
  );

  /**
   * Only crossing INTO another column is handled here, so the card appears in
   * its new list while still held. Reordering within a column is left to the
   * drop: changing the list on every hover would re-measure mid-animation and
   * make the cards jitter under the cursor.
   */
  const onDragOver = useCallback((event: DragOverEvent) => {
    const { active, over } = event;
    if (!over || dataOf(active)?.type !== 'card') return;

    const overData = dataOf(over);
    const targetColumnId = overData?.columnId;
    if (!targetColumnId) return;

    setDragBoard((previous) => {
      const current = previous;
      if (!current) return previous;

      const found = cache.findCard(current, String(active.id));
      if (!found || found.column.id === targetColumnId) return current;

      const index =
        overData.type === 'card'
          ? (cache.findCard(current, String(over.id))?.index ?? 0)
          : (current.columns.find((c) => c.id === targetColumnId)?.cards.length ?? 0);

      return cache.moveCard(current, String(active.id), targetColumnId, index);
    });
  }, []);

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      const current = dragBoard ?? board;
      const activeType = dataOf(active)?.type;
      const activeIdValue = String(active.id);
      const start = origin.current;

      setDragBoard(null);
      setActiveId(null);
      origin.current = null;

      if (activeType === 'column') {
        if (!over || dataOf(over)?.type !== 'column' || over.id === active.id) return;
        const to = current.columns.findIndex((c) => c.id === String(over.id));
        const from = current.columns.findIndex((c) => c.id === activeIdValue);
        if (to === -1 || from === -1 || to === from) return;

        commit(cache.moveColumn(current, activeIdValue, to), () =>
          moveColumnMutation.mutate({ columnId: activeIdValue, position: to }),
        );
        return;
      }

      if (activeType !== 'card' || !start) return;

      // Reorder within the column: the card being hovered marks the slot.
      let next = current;
      const overData = over ? dataOf(over) : null;
      if (overData?.type === 'card') {
        const held = cache.findCard(current, activeIdValue);
        const target = cache.findCard(current, String(over!.id));
        if (held && target && target.column.id === held.column.id && target.index !== held.index) {
          next = cache.moveCard(current, activeIdValue, held.column.id, target.index);
        }
      }

      const final = cache.findCard(next, activeIdValue);
      if (!final) return;
      // Dropped back where it came from — no request worth making.
      if (final.column.id === start.columnId && final.index === start.index) return;

      commit(next, () =>
        moveCardMutation.mutate({
          cardId: activeIdValue,
          columnId: final.column.id,
          position: final.index,
        }),
      );
    },
    [board, dragBoard, commit, moveCardMutation, moveColumnMutation],
  );

  const onDragCancel = useCallback(() => {
    setDragBoard(null);
    setActiveId(null);
    origin.current = null;
  }, []);

  /**
   * Columns and cards are dragged in the same context, so the pointer must only
   * ever be matched against drop targets of the kind being dragged — otherwise
   * a column would try to drop into a card.
   */
  const collisionDetection = useCallback<CollisionDetection>((args) => {
    const draggingColumn = dataOf(args.active)?.type === 'column';
    const droppableContainers = args.droppableContainers.filter((container) => {
      const isColumn = dataOf(container)?.type === 'column';
      return draggingColumn ? isColumn : !isColumn;
    });
    return closestCorners({ ...args, droppableContainers });
  }, []);

  const activeCard = activeId ? cache.findCard(view, activeId)?.card : undefined;
  const activeColumn = activeId ? view.columns.find((c) => c.id === activeId) : undefined;

  /** Spoken by screen readers; without these dnd-kit only announces raw ids. */
  const announcements = useMemo<Announcements>(() => {
    const describe = (id: string | number) => {
      const value = String(id);
      const card = cache.findCard(view, value);
      if (card) return `card ${card.card.title}`;
      const column = view.columns.find((c) => c.id === value || `body:${c.id}` === value);
      return column ? `column ${column.title}` : 'the board';
    };

    return {
      onDragStart: ({ active }) => `Picked up ${describe(active.id)}.`,
      onDragOver: ({ active, over }) =>
        over
          ? `${describe(active.id)} is over ${describe(over.id)}.`
          : `${describe(active.id)} is no longer over a drop target.`,
      onDragEnd: ({ active, over }) =>
        over
          ? `${describe(active.id)} was dropped on ${describe(over.id)}.`
          : `${describe(active.id)} was dropped.`,
      onDragCancel: ({ active }) => `Moving ${describe(active.id)} was cancelled.`,
    };
  }, [view]);

  return {
    /** The board to render: the drag draft while dragging, the cache otherwise. */
    view,
    sensors,
    collisionDetection,
    announcements,
    activeCard,
    activeColumn,
    error,
    dismissError: useCallback(() => setError(null), []),
    handlers: { onDragStart, onDragOver, onDragEnd, onDragCancel },
  };
}
