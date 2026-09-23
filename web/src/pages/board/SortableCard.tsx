import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Card } from '../../api/types';
import styles from './Board.module.css';
import { CardItem } from './CardItem';
import { DragHandle } from './DragHandle';

interface Props {
  card: Card;
  columnId: string;
  onOpen: () => void;
}

export function SortableCard({ card, columnId, onOpen }: Props) {
  // `columnId` travels with the draggable so the drag handlers can tell which
  // column a card is currently over without searching the board for it.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: 'card', columnId },
  });

  return (
    <li
      ref={setNodeRef}
      className={styles.card}
      // Translate, not Transform: Transform would also apply scale, and a card
      // that grows as it passes another looks broken.
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // While held, the original stays in place as a faint outline and the
      // DragOverlay renders the copy that follows the pointer.
      data-dragging={isDragging || undefined}
    >
      <CardItem
        card={card}
        onOpen={onOpen}
        handle={
          <DragHandle label={`card ${card.title}`} attributes={attributes} listeners={listeners} />
        }
      />
    </li>
  );
}
