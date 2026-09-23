import { useMutation } from '@tanstack/react-query';
import type { Column } from '../../api/types';
import { InlineCreate } from '../../components/InlineCreate';
import { InlineEdit } from '../../components/InlineEdit';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';
import { CardItem } from './CardItem';
import type { BoardActions } from './useBoardActions';

interface Props {
  column: Column;
  actions: BoardActions;
  onOpenCard: (cardId: string) => void;
}

export function ColumnView({ column, actions, onOpenCard }: Props) {
  const rename = useMutation({
    mutationFn: (title: string) => actions.renameColumn(column.id, title),
  });
  const remove = useMutation({ mutationFn: () => actions.deleteColumn(column.id) });

  const confirmDelete = () => {
    const count = column.cards.length;
    const detail = count > 0 ? ` and its ${count} card${count === 1 ? '' : 's'}` : '';
    // A native confirm for a destructive, cascading action: it is keyboard
    // accessible and impossible to miss, which a custom popover has to earn.
    if (window.confirm(`Delete the column "${column.title}"${detail}?`)) remove.mutate();
  };

  return (
    <section className={styles.column} aria-label={column.title}>
      <header className={styles.columnHeader}>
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

      <ul className={styles.cardList}>
        {column.cards.map((card) => (
          <CardItem key={card.id} card={card} onOpen={() => onOpenCard(card.id)} />
        ))}
      </ul>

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
