import type { useSortable } from '@dnd-kit/sortable';
import styles from './Board.module.css';

type Sortable = ReturnType<typeof useSortable>;

interface Props {
  /** What is being reordered, e.g. `card "Write tests"`. */
  label: string;
  attributes: Sortable['attributes'];
  listeners: Sortable['listeners'];
}

/**
 * A dedicated grip, rather than dragging by the whole card.
 *
 * The keyboard sensor claims Space and Enter on whatever element carries the
 * drag listeners. A card is also the button that opens its dialog, so putting
 * them on the card itself would make it impossible to open a card by keyboard.
 * With a separate handle, Enter on the card opens it and Space on the grip
 * picks it up.
 */
export function DragHandle({ label, attributes, listeners }: Props) {
  return (
    <button
      type="button"
      className={styles.handle}
      aria-label={`Reorder ${label}`}
      {...attributes}
      {...listeners}
    >
      <span aria-hidden="true">⠿</span>
    </button>
  );
}
