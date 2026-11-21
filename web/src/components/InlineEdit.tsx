import { useState, type KeyboardEvent } from 'react';
import styles from './InlineEdit.module.css';

interface Props {
  value: string;
  /** What is being renamed, for the accessible name. */
  label: string;
  onSave: (value: string) => void;
  editable?: boolean;
  maxLength?: number;
  className?: string;
}

/** Enter or blur saves, Escape cancels. A real button, so it is reachable by keyboard. */
export function InlineEdit({
  value,
  label,
  onSave,
  editable = true,
  maxLength = 120,
  className,
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);

  if (!editable || draft === null) {
    const text = <span className={className}>{value}</span>;
    if (!editable) return text;
    return (
      <button
        type="button"
        className={`${styles.trigger} ${className ?? ''}`}
        aria-label={`Rename ${label}`}
        onClick={() => setDraft(value)}
      >
        {value}
      </button>
    );
  }

  const commit = () => {
    const trimmed = draft.trim();
    setDraft(null);
    if (trimmed && trimmed !== value) onSave(trimmed);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') commit();
    if (event.key === 'Escape') setDraft(null);
  };

  return (
    <input
      autoFocus
      className={`${styles.input} ${className ?? ''}`}
      aria-label={`${label} title`}
      value={draft}
      maxLength={maxLength}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={commit}
      // The column header is draggable; selecting text must not pick the column up.
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}
