import type { Card } from '../../api/types';
import styles from './Board.module.css';

interface Props {
  card: Card;
  onOpen: () => void;
}

/** A card in a column. Presentational — the drag behaviour wraps it later. */
export function CardItem({ card, onOpen }: Props) {
  return (
    <li className={styles.card}>
      <button type="button" className={styles.cardButton} onClick={onOpen}>
        <span className={styles.cardTitle}>{card.title}</span>
        {card.description && <span className={styles.cardDescription}>{card.description}</span>}
      </button>
    </li>
  );
}
