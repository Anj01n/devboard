import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import controls from '../styles/controls.module.css';
import styles from './InlineCreate.module.css';

interface Props {
  triggerLabel: string;
  placeholder: string;
  submitLabel: string;
  maxLength: number;
  onCreate: (title: string) => Promise<unknown>;
  className?: string;
}

/**
 * A "+ Add" button that turns into a small form.
 *
 * After a successful create the form stays open with an empty field: adding
 * several cards in a row is the normal case, and reopening the form for each
 * one would make that tedious.
 */
export function InlineCreate({
  triggerLabel,
  placeholder,
  submitLabel,
  maxLength,
  onCreate,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');

  const create = useMutation({
    mutationFn: onCreate,
    onSuccess: () => setTitle(''),
  });

  if (!open) {
    return (
      <button
        type="button"
        className={`${controls.ghost} ${styles.trigger} ${className ?? ''}`}
        onClick={() => setOpen(true)}
      >
        {triggerLabel}
      </button>
    );
  }

  const close = () => {
    setOpen(false);
    setTitle('');
    create.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (trimmed) create.mutate(trimmed);
  };

  return (
    <form className={`${styles.form} ${className ?? ''}`} onSubmit={submit}>
      <input
        // Same reasoning as InlineEdit: the form only exists because the user
        // just asked to type into it.
        autoFocus
        className={controls.input}
        aria-label={placeholder}
        placeholder={placeholder}
        maxLength={maxLength}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e: KeyboardEvent) => e.key === 'Escape' && close()}
      />
      <div className={styles.actions}>
        <button className={controls.primary} type="submit" disabled={create.isPending}>
          {create.isPending ? 'Adding…' : submitLabel}
        </button>
        <button className={controls.ghost} type="button" onClick={close}>
          Cancel
        </button>
      </div>
      {create.isError && (
        <p className={controls.error} role="alert">
          {create.error.message}
        </p>
      )}
    </form>
  );
}
