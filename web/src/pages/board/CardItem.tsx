import type { ReactNode } from 'react';
import type { Card } from '../../api/types';
import { Icon } from '../../components/Icon';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';

interface Props {
  card: Card;
  onOpen?: () => void;
  /** Absent in the drag overlay, which is not interactive. */
  handle?: ReactNode;
}

export function CardItem({ card, onOpen, handle }: Props) {
  return (
    <>
      <button type="button" className={styles.cardButton} onClick={onOpen} disabled={!onOpen}>
        <span className={styles.cardTitle}>{card.title}</span>
        {card.description && (
          <span className={styles.cardMeta} title="Has a description">
            <Icon name="description" size={14} />
            <span className={controls.visuallyHidden}>Has a description</span>
          </span>
        )}
      </button>
      {handle}
    </>
  );
}
