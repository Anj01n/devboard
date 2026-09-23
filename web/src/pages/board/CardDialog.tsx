import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Card } from '../../api/types';
import controls from '../../styles/controls.module.css';
import styles from './CardDialog.module.css';
import type { BoardActions } from './useBoardActions';

interface Props {
  card: Card;
  columnTitle: string;
  actions: BoardActions;
  onClose: () => void;
}

/**
 * Card details, in a native <dialog> opened with showModal().
 *
 * The platform element does what a hand-rolled modal has to reimplement badly:
 * it traps focus, closes on Escape, restores focus to the trigger, and makes
 * the rest of the page inert.
 */
export function CardDialog({ card, columnTitle, actions, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description ?? '');

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const save = useMutation({
    mutationFn: () =>
      actions.updateCard(card.id, {
        title: title.trim(),
        // An emptied textarea clears the field; the server distinguishes null
        // ("clear it") from an absent key ("leave it alone").
        description: description.trim() === '' ? null : description.trim(),
      }),
    onSuccess: onClose,
  });

  const remove = useMutation({
    mutationFn: () => actions.deleteCard(card.id),
    onSuccess: onClose,
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (title.trim()) save.mutate();
  };

  const busy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;

  return (
    // onClose fires for Escape and for dialog.close() alike, so the parent
    // state is cleared no matter how the dialog went away.
    <dialog ref={ref} className={styles.dialog} onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <p className={styles.context}>in {columnTitle}</p>

        <label className={styles.label} htmlFor="card-title">
          Title
        </label>
        <input
          id="card-title"
          className={controls.input}
          value={title}
          maxLength={200}
          required
          onChange={(e) => setTitle(e.target.value)}
        />

        <label className={styles.label} htmlFor="card-description">
          Description
        </label>
        <textarea
          id="card-description"
          className={styles.textarea}
          value={description}
          maxLength={2000}
          rows={6}
          placeholder="Add more detail…"
          onChange={(e) => setDescription(e.target.value)}
        />

        {error && (
          <p className={controls.error} role="alert">
            {error.message}
          </p>
        )}

        <div className={styles.actions}>
          <button
            className={controls.danger}
            type="button"
            disabled={busy}
            onClick={() => remove.mutate()}
          >
            Delete card
          </button>
          <div className={styles.rightActions}>
            <button className={controls.ghost} type="button" onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button className={controls.primary} type="submit" disabled={busy}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
