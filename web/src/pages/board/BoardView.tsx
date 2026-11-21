import { DndContext, DragOverlay } from '@dnd-kit/core';
import { horizontalListSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { BoardDetail } from '../../api/types';
import { InlineCreate } from '../../components/InlineCreate';
import { InlineEdit } from '../../components/InlineEdit';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';
import { CardDialog } from './CardDialog';
import { CardItem } from './CardItem';
import { MembersDialog } from './MembersDialog';
import { findCard } from './board-cache';
import { SortableColumn } from './SortableColumn';
import { useBoardActions } from './useBoardActions';
import { useBoardDnd } from './useBoardDnd';
import { useBoardRealtime } from './useBoardRealtime';

/** A loaded board. Split from BoardPage so the hooks below run unconditionally. */
export function BoardView({ board }: { board: BoardDetail }) {
  const navigate = useNavigate();
  const actions = useBoardActions(board.id);
  const dnd = useBoardDnd(board);
  const realtime = useBoardRealtime(board.id);
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [membersOpen, setMembersOpen] = useState(false);

  const rename = useMutation({ mutationFn: actions.renameBoard });
  const remove = useMutation({
    mutationFn: actions.deleteBoard,
    onSuccess: () => void navigate('/', { replace: true }),
  });

  // The cache, plus the pending move while a card is being dragged.
  const view = dnd.view;
  const isOwner = view.role === 'OWNER';
  const open = openCardId ? findCard(view, openCardId) : null;

  const confirmDelete = () => {
    if (window.confirm(`Delete the board "${view.title}" with all its columns and cards?`)) {
      remove.mutate();
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.boardHeader}>
        <h1 className={styles.boardTitle}>
          <InlineEdit
            value={view.title}
            label="board"
            // Members may work inside a board but not administer it. The server
            // enforces this; hiding the control is about not offering an action
            // that would only fail.
            editable={isOwner}
            onSave={(title) => rename.mutate(title)}
          />
        </h1>
        <span className={styles.realtime} role="status" data-status={realtime}>
          <span className={styles.realtimeDot} aria-hidden="true" />
          {realtime === 'live' ? 'Live' : realtime === 'connecting' ? 'Connecting…' : 'Offline'}
        </span>

        <button type="button" className={controls.button} onClick={() => setMembersOpen(true)}>
          Members
        </button>

        {isOwner && (
          <button
            type="button"
            className={controls.danger}
            disabled={remove.isPending}
            onClick={confirmDelete}
          >
            Delete board
          </button>
        )}
      </header>

      {(rename.isError || remove.isError || dnd.error) && (
        <p className={`${controls.error} ${styles.headerError}`} role="alert">
          {dnd.error ?? (rename.error ?? remove.error)?.message}
        </p>
      )}

      <DndContext
        sensors={dnd.sensors}
        collisionDetection={dnd.collisionDetection}
        accessibility={{ announcements: dnd.announcements }}
        {...dnd.handlers}
      >
        <SortableContext
          items={view.columns.map((column) => column.id)}
          strategy={horizontalListSortingStrategy}
        >
          <div className={styles.columns}>
            {view.columns.map((column) => (
              <SortableColumn
                key={column.id}
                column={column}
                actions={actions}
                onOpenCard={setOpenCardId}
              />
            ))}

            <InlineCreate
              className={styles.addColumn}
              triggerLabel="+ Add a column"
              placeholder="Column title"
              submitLabel="Add column"
              maxLength={80}
              onCreate={actions.createColumn}
            />
          </div>
        </SortableContext>

        {/*
          The overlay is rendered outside the scrolling board, so a dragged
          card follows the pointer over the whole page instead of being clipped
          by its column's overflow.
        */}
        <DragOverlay>
          {dnd.activeCard ? (
            <div className={styles.overlayCard}>
              <CardItem card={dnd.activeCard} />
            </div>
          ) : dnd.activeColumn ? (
            <div className={styles.overlayColumn}>
              <span>{dnd.activeColumn.title}</span>
              <span className={styles.count}>{dnd.activeColumn.cards.length}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {open && (
        <CardDialog
          // Remounts when a different card is opened, so the form fields start
          // from that card's values instead of the previous one's.
          key={open.card.id}
          card={open.card}
          columnTitle={open.column.title}
          actions={actions}
          onClose={() => setOpenCardId(null)}
        />
      )}

      {membersOpen && (
        <MembersDialog boardId={view.id} isOwner={isOwner} onClose={() => setMembersOpen(false)} />
      )}
    </div>
  );
}
