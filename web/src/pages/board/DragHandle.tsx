import type { useSortable } from '@dnd-kit/sortable';
import { Icon } from '../../components/Icon';
import { Tooltip } from '../../components/Tooltip';
import styles from './Board.module.css';

type Sortable = ReturnType<typeof useSortable>;

interface Props {
  /** What is being reordered, e.g. `card "Write tests"`. */
  label: string;
  hint: string;
  attributes: Sortable['attributes'];
  /**
   * The keyboard sensor only starts from the activator, which is what lets
   * pointer listeners cover the whole card without stealing Space and Enter
   * from the card's own button.
   */
  setActivatorNodeRef: Sortable['setActivatorNodeRef'];
}

export function DragHandle({ label, hint, attributes, setActivatorNodeRef }: Props) {
  return (
    <Tooltip text={hint}>
      <button
        type="button"
        ref={setActivatorNodeRef}
        className={styles.handle}
        aria-label={`Reorder ${label}`}
        {...attributes}
      >
        <Icon name="grip" size={14} />
      </button>
    </Tooltip>
  );
}
