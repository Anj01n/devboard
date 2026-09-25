import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Column } from '../../api/types';
import { InlineCreate } from '../../components/InlineCreate';
import { InlineEdit } from '../../components/InlineEdit';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';
import { SortableCard } from './SortableCard';
import type { BoardActions } from './useBoardActions';

interface Props {
  column: Column;
  actions: BoardActions;
  onOpenCard: (cardId: string) => void;
  handle?: ReactNode;
  /** Drag listeners for the header, so the column can be grabbed by its title. */
  headerProps?: Record<string, unknown>;
}

export function ColumnView({ column, actions, onOpenCard, handle, headerProps }: Props) {
  const rename = useMutation({
    mutationFn: (title: string) => actions.renameColumn(column.id, title),
  });
  const remove = useMutation({ mutationFn: () => actions.deleteColumn(column.id) });

  /**
   * The free space under the last card is a drop target, so a card can be
   * dropped at the end of a list — and into an empty column, which has no
   * cards to aim at.
   *
   * It is a strip AFTER the cards rather than the whole <ul>, and that matters
   * for keyboard dragging. The arrow keys pick the drop target whose corners
   * are nearest; a target spanning the entire list starts at almost the same
   * y as the first card, so in a short column it beat the next card and the
   * selection got stuck on the list itself, moving one pixel per keypress.
   * (With three cards the list was tall enough that the card won — it worked
   * by luck, not by design.) A strip below the cards can never be nearer than
   * the card directly beneath.
   */
  const { setNodeRef, isOver } = useDroppable({
    id: `body:${column.id}`,
    data: { type: 'column-body', columnId: column.id },
  });

  const confirmDelete = () => {
    const count = column.cards.length;
    const detail = count > 0 ? ` and its ${count} card${count === 1 ? '' : 's'}` : '';
    // A native confirm for a destructive, cascading action: it is keyboard
    // accessible and impossible to miss, which a custom popover has to earn.
    if (window.confirm(`Delete the column "${column.title}"${detail}?`)) remove.mutate();
  };

  return (
    <section className={styles.column} aria-label={column.title}>
      <header className={styles.columnHeader} {...headerProps}>
        {handle}
        <h2 className={styles.columnTitle}>
          <InlineEdit
            value={column.title}
            label="column"
            maxLength={80}
            onSave={(title) => rename.mutate(title)}
          />
        </h2>
        <span className={styles.count} aria-label={`${column.cards.length} cards`}>
          {column.cards.length}
        </span>
        <button
          type="button"
          className={controls.ghost}
          aria-label={`Delete column ${column.title}`}
          disabled={remove.isPending}
          onClick={confirmDelete}
        >
          ×
        </button>
      </header>

      {(rename.isError || remove.isError) && (
        <p className={controls.error} role="alert">
          {(rename.error ?? remove.error)?.message}
        </p>
      )}

      <SortableContext
        items={column.cards.map((card) => card.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className={styles.cardList}>
          {column.cards.map((card) => (
            <SortableCard
              key={card.id}
              card={card}
              columnId={column.id}
              onOpen={() => onOpenCard(card.id)}
            />
          ))}
          <li
            ref={setNodeRef}
            className={styles.dropZone}
            data-over={isOver || undefined}
            aria-hidden="true"
          />
        </ul>
      </SortableContext>

      <InlineCreate
        triggerLabel="+ Add a card"
        placeholder="Card title"
        submitLabel="Add card"
        maxLength={200}
        onCreate={(title) => actions.createCard(column.id, title)}
      />
    </section>
  );
}
