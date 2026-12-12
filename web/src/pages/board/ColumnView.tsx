import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { Column } from '../../api/types';
import { Icon } from '../../components/Icon';
import { InlineCreate } from '../../components/InlineCreate';
import { InlineEdit } from '../../components/InlineEdit';
import { Menu, MenuItem } from '../../components/Menu';
import { Tooltip } from '../../components/Tooltip';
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
  const [adding, setAdding] = useState(false);
  const rename = useMutation({
    mutationFn: (title: string) => actions.renameColumn(column.id, title),
  });
  const remove = useMutation({ mutationFn: () => actions.deleteColumn(column.id) });

  /*
   * A strip after the cards, not the whole list: keyboard dragging picks the
   * nearest target by its corners, and a list-sized target beat the next card
   * in short columns, trapping the selection on the list itself.
   */
  const { setNodeRef, isOver } = useDroppable({
    id: `body:${column.id}`,
    data: { type: 'column-body', columnId: column.id },
  });

  const isEmpty = column.cards.length === 0;

  const confirmDelete = () => {
    const count = column.cards.length;
    const detail = count > 0 ? ` and its ${count} card${count === 1 ? '' : 's'}` : '';
    if (window.confirm(`Delete the column "${column.title}"${detail}?`)) remove.mutate();
  };

  return (
    <section className={styles.column} aria-label={column.title}>
      <header className={styles.columnHeader} {...headerProps}>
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
        <span className={styles.columnActions}>
          {handle}
          <Tooltip text="Add a card to this column">
            <button
              type="button"
              className={controls.iconButton}
              aria-label={`Add a card to ${column.title}`}
              onClick={() => setAdding(true)}
            >
              <Icon name="plus" size={14} />
            </button>
          </Tooltip>
          <Menu label={`Actions for column ${column.title}`}>
            <MenuItem tone="danger" onSelect={confirmDelete}>
              Delete column
            </MenuItem>
          </Menu>
        </span>
      </header>

      {(rename.isError || remove.isError) && (
        <p className={controls.alert} role="alert">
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
            data-empty={isEmpty || undefined}
          >
            {isEmpty && (
              <span className={styles.emptyText}>
                <span>No cards</span>
                <span>Drag a card here or add one</span>
              </span>
            )}
          </li>
        </ul>
      </SortableContext>

      <InlineCreate
        triggerLabel="Add card"
        hint="A task, idea or bug: goes to the end of the column"
        placeholder="Card title"
        submitLabel="Add card"
        maxLength={200}
        open={adding}
        onOpenChange={setAdding}
        onCreate={(title) => actions.createCard(column.id, title)}
      />
    </section>
  );
}
