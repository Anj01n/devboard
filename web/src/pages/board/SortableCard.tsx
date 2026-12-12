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
  // columnId rides along so the drag handlers know the card's column without a lookup.
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id, data: { type: 'card', columnId } });

  return (
    <li
      ref={setNodeRef}
      className={styles.card}
      // Translate, not Transform: scaling a card as it passes another looks broken.
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-dragging={isDragging || undefined}
      // On the whole card, because grabbing the card itself is what everyone tries
      // first. The 5px activation distance keeps a click a click.
      {...listeners}
    >
      <CardItem
        card={card}
        onOpen={onOpen}
        handle={
          <DragHandle
            label={`card ${card.title}`}
            hint="Drag to move the card"
            attributes={attributes}
            setActivatorNodeRef={setActivatorNodeRef}
          />
        }
      />
    </li>
  );
}
