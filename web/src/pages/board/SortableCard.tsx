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
      // Translate, not Transform: Transform would also apply scale, and a card
      // that grows as it passes another looks broken.
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // While held, the original stays in place as a faint outline and the
      // DragOverlay renders the copy that follows the pointer.
      data-dragging={isDragging || undefined}
      /**
       * The listeners sit on the WHOLE card, so it can be picked up anywhere —
       * grabbing only a small grip is undiscoverable, and the first thing
       * anyone tries is the card itself.
       *
       * Safe to combine with the card's button because of two things: the
       * pointer sensor needs 5px of movement, so a click stays a click; and
       * the keyboard sensor only starts from the activator node (the grip),
       * so Enter and Space on the card still open it.
       */
      {...listeners}
    >
      <CardItem
        card={card}
        onOpen={onOpen}
        handle={
          <DragHandle
            label={`card ${card.title}`}
            attributes={attributes}
            setActivatorNodeRef={setActivatorNodeRef}
          />
        }
      />
    </li>
  );
}
