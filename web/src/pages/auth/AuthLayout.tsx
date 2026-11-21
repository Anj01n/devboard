import type { ReactNode } from 'react';
import styles from './AuthPage.module.css';

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

const previewColumns = [
  { title: 'To do', cards: [72, 54, 64] },
  { title: 'In progress', cards: [60, 80] },
  { title: 'Done', cards: [48] },
];

/** The product itself in miniature, built from the same pieces as the board. */
function BoardPreview() {
  return (
    <aside className={styles.preview} aria-hidden="true">
      <div className={styles.previewBoard}>
        <div className={styles.previewBar}>
          <span className={styles.previewTitle}>Product launch</span>
          <span className={styles.previewLive}>
            <span className={styles.previewDot} />
            Live
          </span>
        </div>
        <div className={styles.previewColumns}>
          {previewColumns.map((column) => (
            <div key={column.title} className={styles.previewColumn}>
              <span className={styles.previewColumnTitle}>{column.title}</span>
              {column.cards.map((width) => (
                <span key={width} className={styles.previewCard}>
                  <span style={{ width: `${width}%` }} />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className={styles.previewCaption}>
        Boards that update for everyone on them, as it happens.
      </p>
    </aside>
  );
}

export function AuthLayout({ title, subtitle, children, footer }: Props) {
  return (
    <div className={styles.page}>
      <main className={styles.side}>
        <span className={styles.brand}>
          <span className={styles.logo} aria-hidden="true">
            D
          </span>
          DevBoard
        </span>
        <div className={styles.content}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.subtitle}>{subtitle}</p>
          {children}
          <p className={styles.footer}>{footer}</p>
        </div>
      </main>
      <BoardPreview />
    </div>
  );
}
