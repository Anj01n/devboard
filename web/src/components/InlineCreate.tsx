import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import controls from '../styles/controls.module.css';
import { Icon } from './Icon';
import { Tooltip } from './Tooltip';
import styles from './InlineCreate.module.css';

interface Props {
  triggerLabel: string;
  /** Tooltip of the trigger: what the new item is for. */
  hint: string;
  placeholder: string;
  submitLabel: string;
  maxLength: number;
  onCreate: (title: string) => Promise<unknown>;
  /** Lets a parent open the form, e.g. from a "+" in a column header. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  variant?: 'row' | 'outlined';
  className?: string;
}

/** Stays open after a create: adding several items in a row is the normal case. */
export function InlineCreate({
  triggerLabel,
  hint,
  placeholder,
  submitLabel,
  maxLength,
  onCreate,
  open: controlledOpen,
  onOpenChange,
  variant = 'row',
  className,
}: Props) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = (value: boolean) => {
    setLocalOpen(value);
    onOpenChange?.(value);
  };
  const [title, setTitle] = useState('');

  const create = useMutation({
    mutationFn: onCreate,
    onSuccess: () => setTitle(''),
  });

  if (!open) {
    return (
      <Tooltip text={hint}>
        <button
          type="button"
          className={`${styles.trigger} ${className ?? ''}`}
          data-variant={variant}
          onClick={() => setOpen(true)}
        >
          <Icon name="plus" size={14} />
          {triggerLabel}
        </button>
      </Tooltip>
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
    <form
      className={`${styles.form} ${className ?? ''}`}
      onSubmit={submit}
      onKeyDown={(e: KeyboardEvent) => e.key === 'Escape' && close()}
    >
      <input
        autoFocus
        className={controls.input}
        aria-label={placeholder}
        placeholder={placeholder}
        maxLength={maxLength}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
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
