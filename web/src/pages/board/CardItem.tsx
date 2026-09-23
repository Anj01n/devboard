import type { ReactNode } from 'react';
import type { Card } from '../../api/types';
import styles from './Board.module.css';

interface Props {
  card: Card;
  onOpen?: () => void;
  /** The drag grip; absent in the drag overlay, which is not interactive. */
  handle?: ReactNode;
}

/** The visual card. Sorting behaviour wraps it; see SortableCard. */
export function CardItem({ card, onOpen, handle }: Props) {
  return (
    <div className={styles.cardInner}>
      {handle}
      <button type="button" className={styles.cardButton} onClick={onOpen} disabled={!onOpen}>
        <span className={styles.cardTitle}>{card.title}</span>
        {card.description && <span className={styles.cardDescription}>{card.description}</span>}
      </button>
    </div>
  );
}
