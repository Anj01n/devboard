import { useState, type KeyboardEvent } from 'react';
import styles from './InlineEdit.module.css';

interface Props {
  value: string;
  /** What is being renamed, for the button's accessible name. */
  label: string;
  onSave: (value: string) => void;
  editable?: boolean;
  maxLength?: number;
  className?: string;
}

/**
 * Click the text to edit it. Enter or blur saves, Escape cancels.
 *
 * The read state is a real <button>, not a div with onClick: that makes it
 * reachable by keyboard and announced as an action, which a div never is.
 */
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
    // Nothing to do for an unchanged or emptied title — an empty one would be
    // rejected by the server anyway.
    if (trimmed && trimmed !== value) onSave(trimmed);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') commit();
    if (event.key === 'Escape') setDraft(null);
  };

  return (
    <input
      // Autofocus is right here: the field appears in response to a click
      // whose only purpose was to start typing in it.
      autoFocus
      className={`${styles.input} ${className ?? ''}`}
      aria-label={`${label} title`}
      value={draft}
      maxLength={maxLength}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={commit}
      // A column header is a drag target. Without this, dragging across the
      // text to select it would pick the column up instead.
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}
