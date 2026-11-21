import styles from './Avatar.module.css';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

interface Props {
  name: string;
  size?: 'sm' | 'md';
}

export function Avatar({ name, size = 'md' }: Props) {
  return (
    <span className={styles.avatar} data-size={size} title={name} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** Reversed in CSS so each avatar overlaps the next one and its initials stay readable. */
export function AvatarStack({ names, label }: { names: string[]; label: string }) {
  return (
    <span className={styles.stack} role="img" aria-label={label}>
      {[...names].reverse().map((name, index) => (
        <Avatar key={`${name}-${index}`} name={name} size="sm" />
      ))}
    </span>
  );
}
