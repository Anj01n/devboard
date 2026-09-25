import type { useSortable } from '@dnd-kit/sortable';
import styles from './Board.module.css';

type Sortable = ReturnType<typeof useSortable>;

interface Props {
  /** What is being reordered, e.g. `card "Write tests"`. */
  label: string;
  attributes: Sortable['attributes'];
  /**
   * Marks this button as the drag ACTIVATOR. The keyboard sensor refuses to
   * start unless the keydown came from the activator, which is what lets the
   * pointer listeners live on the whole card without Space and Enter being
   * stolen from the card's own button.
   */
  setActivatorNodeRef: Sortable['setActivatorNodeRef'];
  /**
   * Only for targets whose pointer listeners belong on the handle alone —
   * columns, whose header holds a rename field that must stay selectable.
   */
  listeners?: Sortable['listeners'];
}

export function DragHandle({ label, attributes, setActivatorNodeRef, listeners }: Props) {
  return (
    <button
      type="button"
      ref={setActivatorNodeRef}
      className={styles.handle}
      aria-label={`Reorder ${label}`}
      {...attributes}
      {...listeners}
    >
      <span aria-hidden="true">⠿</span>
    </button>
  );
}
