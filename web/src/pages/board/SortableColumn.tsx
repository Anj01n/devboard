import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Column } from '../../api/types';
import styles from './Board.module.css';
import { ColumnView } from './ColumnView';
import { DragHandle } from './DragHandle';
import type { BoardActions } from './useBoardActions';

interface Props {
  column: Column;
  actions: BoardActions;
  onOpenCard: (cardId: string) => void;
}

export function SortableColumn({ column, actions, onOpenCard }: Props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.id, data: { type: 'column' } });

  return (
    <div
      ref={setNodeRef}
      className={styles.columnWrapper}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-dragging={isDragging || undefined}
    >
      <ColumnView
        column={column}
        actions={actions}
        onOpenCard={onOpenCard}
        // Dragging a column starts from its header — the whole column cannot
        // be the target, because it contains the cards, which drag themselves.
        headerProps={listeners}
        handle={
          <DragHandle
            label={`column ${column.title}`}
            attributes={attributes}
            setActivatorNodeRef={setActivatorNodeRef}
          />
        }
      />
    </div>
  );
}
