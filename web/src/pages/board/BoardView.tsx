import { DndContext, DragOverlay } from '@dnd-kit/core';
import { horizontalListSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { useState } from 'react';
import { InlineCreate } from '../../components/InlineCreate';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';
import { useBoard } from './useBoard';
import { CardDialog } from './CardDialog';
import { CardItem } from './CardItem';
import { findCard } from './board-cache';
import { SortableColumn } from './SortableColumn';
import { useBoardActions } from './useBoardActions';
import { useBoardDnd } from './useBoardDnd';

export function BoardView() {
  const board = useBoard();
  const actions = useBoardActions(board.id);
  const dnd = useBoardDnd(board);
  const [openCardId, setOpenCardId] = useState<string | null>(null);

  const view = dnd.view;
  const open = openCardId ? findCard(view, openCardId) : null;

  return (
    <>
      {dnd.error && (
        <p className={`${controls.alert} ${styles.banner}`} role="alert">
          {dnd.error}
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
          <div className={styles.canvas}>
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
              variant="outlined"
              triggerLabel="Add column"
              hint="A stage of your work, like Review or Blocked"
              placeholder="Column title"
              submitLabel="Add column"
              maxLength={80}
              onCreate={actions.createColumn}
            />
          </div>
        </SortableContext>

        {/* Outside the scrolling canvas, so the lifted card is never clipped by it. */}
        <DragOverlay>
          {dnd.activeCard ? (
            <div className={`${styles.card} ${styles.overlayCard}`}>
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
          // Remounts per card, so the form starts from that card's values.
          key={open.card.id}
          card={open.card}
          columnTitle={open.column.title}
          actions={actions}
          onClose={() => setOpenCardId(null)}
        />
      )}
    </>
  );
}
