import styles from './Charts.module.css';

export interface BarListItem {
  key: string;
  label: string;
  value: number;
  /** Drawn in the accent; everything else stays neutral. */
  highlight?: boolean;
  note?: string;
}

/** Horizontal bars with the value at the tip. Plain HTML, so labels wrap and read as text. */
export function BarList({ items, label }: { items: BarListItem[]; label: string }) {
  const max = Math.max(...items.map((item) => item.value), 1);

  return (
    <ul className={styles.barList} aria-label={label}>
      {items.map((item) => (
        <li key={item.key} className={styles.barRow}>
          <span className={styles.barLabel}>
            {item.label}
            {item.note && <span className={styles.barNote}> {item.note}</span>}
          </span>
          <span className={styles.barTrack}>
            <span
              className={styles.bar}
              data-highlight={item.highlight || undefined}
              style={{ width: `${(item.value / max) * 100}%` }}
            />
            <span className={styles.barValue}>{item.value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
