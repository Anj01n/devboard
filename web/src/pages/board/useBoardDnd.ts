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

/** Where the held card currently is meant to go. */
interface PendingMove {
  cardId: string;
  columnId: string;
  index: number;
}

const dataOf = (value: { data: { current?: unknown } }): DragData | null =>
  (value.data.current as DragData | undefined) ?? null;

/**
 * A drag is stored as an intent, not as a copy of the board: the view is always
 * derived from the live cache, so changes from other people that arrive while a
 * card is held stay visible and cannot be overwritten by a stale snapshot on drop.
 */
export function useBoardDnd(board: BoardDetail) {
  const queryClient = useQueryClient();
  const key = queryKeys.boards.detail(board.id);

  const [pending, setPending] = useState<PendingMove | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const origin = useRef<{ columnId: string; index: number } | null>(null);
  /** Only the last in-flight move's response is applied. */
  const inFlight = useRef(0);

  const view = useMemo(
    () =>
      pending ? cache.moveCard(board, pending.cardId, pending.columnId, pending.index) : board,
    [board, pending],
  );

  const sensors = useSensors(
    // A card is also a button; 5px of travel keeps a click a click.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const settle = useCallback(() => {
    inFlight.current -= 1;
  }, []);

  const recover = useCallback(
    (e: Error) => {
      setError(e.message);
      // Rolling back to a snapshot would be wrong if later moves succeeded.
      void queryClient.invalidateQueries({ queryKey: key });
    },
    [queryClient, key],
  );

  const moveCardMutation = useMutation({
    // Serialised: each move's index is relative to the layout the previous one produced.
    scope: { id: `board-move:${board.id}` },
    mutationFn: (input: PendingMove) => cardsApi.move(input.cardId, input.columnId, input.index),
    onSuccess: (columns) => {
      if (inFlight.current !== 1) return;
      queryClient.setQueryData<BoardDetail>(key, (b) => (b ? cache.replaceColumns(b, columns) : b));
    },
    onError: recover,
    onSettled: settle,
  });

  const moveColumnMutation = useMutation({
    scope: { id: `board-move:${board.id}` },
    mutationFn: (input: { columnId: string; position: number }) =>
      columnsApi.move(input.columnId, input.position),
    onSuccess: (columns) => {
      if (inFlight.current !== 1) return;
      const order = columns.map((c) => c.id);
      queryClient.setQueryData<BoardDetail>(key, (b) => (b ? cache.applyColumnOrder(b, order) : b));
    },
    onError: recover,
    onSettled: settle,
  });

  const commit = useCallback(
    (apply: (latest: BoardDetail) => BoardDetail, send: () => void) => {
      // An in-flight refetch would land after the optimistic write and undo it.
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<BoardDetail>(key, (latest) => (latest ? apply(latest) : latest));
      inFlight.current += 1;
      setError(null);
      send();
    },
    [queryClient, key],
  );

  const reset = useCallback(() => {
    setPending(null);
    setActiveId(null);
    origin.current = null;
  }, []);

  const onDragStart = useCallback(
    (event: DragStartEvent) => {
      const id = String(event.active.id);
      setActiveId(id);
      const found = cache.findCard(board, id);
      origin.current = found ? { columnId: found.column.id, index: found.index } : null;
    },
    [board],
  );

  /**
   * Only crossing into another column is handled while dragging. Reordering
   * within a column waits for the drop — re-sorting on every hover makes the
   * cards jitter under the cursor.
   */
  const onDragOver = useCallback(
    (event: DragOverEvent) => {
      const { active, over } = event;
      if (!over || dataOf(active)?.type !== 'card') return;

      const overData = dataOf(over);
      const targetColumnId = overData?.columnId;
      if (!targetColumnId) return;

      const cardId = String(active.id);
      const found = cache.findCard(view, cardId);
      if (!found || found.column.id === targetColumnId) return;

      const index =
        overData.type === 'card'
          ? (cache.findCard(view, String(over.id))?.index ?? 0)
          : (view.columns.find((c) => c.id === targetColumnId)?.cards.length ?? 0);

      setPending({ cardId, columnId: targetColumnId, index });
    },
    [view],
  );

  const dropColumn = useCallback(
    (columnId: string, overId: string) => {
      const from = view.columns.findIndex((c) => c.id === columnId);
      const to = view.columns.findIndex((c) => c.id === overId);
      if (from === -1 || to === -1 || from === to) return;

      commit(
        (latest) => cache.moveColumn(latest, columnId, to),
        () => moveColumnMutation.mutate({ columnId, position: to }),
      );
    },
    [view, commit, moveColumnMutation],
  );

  const dropCard = useCallback(
    (cardId: string, overId: string | null) => {
      const start = origin.current;
      if (!start) return;

      const held = cache.findCard(view, cardId);
      // Deleted by someone else while it was in the air.
      if (!held) return;

      const target = overId ? cache.findCard(view, overId) : undefined;
      const final =
        target && target.column.id === held.column.id
          ? { columnId: held.column.id, index: target.index }
          : { columnId: held.column.id, index: held.index };

      if (final.columnId === start.columnId && final.index === start.index) return;

      const move = { cardId, ...final };
      commit(
        (latest) => cache.moveCard(latest, cardId, move.columnId, move.index),
        () => moveCardMutation.mutate(move),
      );
    },
    [view, commit, moveCardMutation],
  );

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      const activeType = dataOf(active)?.type;
      const overType = over ? dataOf(over)?.type : undefined;

      if (activeType === 'column' && over && overType === 'column') {
        dropColumn(String(active.id), String(over.id));
      } else if (activeType === 'card') {
        dropCard(String(active.id), over && overType === 'card' ? String(over.id) : null);
      }
      reset();
    },
    [dropColumn, dropCard, reset],
  );

  /**
   * Columns and cards share one drag context, so the pointer is only matched
   * against drop targets of the kind being dragged.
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

  /** Without these, screen readers hear raw ids. */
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
    view,
    sensors,
    collisionDetection,
    announcements,
    activeCard,
    activeColumn,
    error,
    dismissError: useCallback(() => setError(null), []),
    handlers: { onDragStart, onDragOver, onDragEnd, onDragCancel: reset },
  };
}
