import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Card } from '../../api/types';
import dialog from '../../components/Dialog.module.css';
import { Icon } from '../../components/Icon';
import controls from '../../styles/controls.module.css';
import styles from './CardDialog.module.css';
import type { BoardActions } from './useBoardActions';

interface Props {
  card: Card;
  columnTitle: string;
  actions: BoardActions;
  onClose: () => void;
}

/** A native <dialog>: focus trap, Escape and an inert page come from the platform. */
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
        // null clears the description; an absent key would leave it unchanged.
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
    // onClose fires for Escape and close() alike, so parent state always clears.
    <dialog ref={ref} className={dialog.dialog} aria-labelledby="card-title" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <header className={dialog.head}>
          <span className={dialog.context}>in {columnTitle}</span>
          <button
            type="button"
            className={controls.iconButton}
            aria-label="Close"
            onClick={() => ref.current?.close()}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className={dialog.body}>
          <input
            id="card-title"
            className={styles.title}
            aria-label="Title"
            value={title}
            maxLength={200}
            required
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            className={styles.description}
            aria-label="Description"
            value={description}
            maxLength={2000}
            rows={6}
            placeholder="Add a description…"
            onChange={(e) => setDescription(e.target.value)}
          />
          {error && (
            <p className={controls.alert} role="alert">
              {error.message}
            </p>
          )}
        </div>

        <footer className={dialog.footer}>
          <button
            className={controls.danger}
            type="button"
            disabled={busy}
            onClick={() => remove.mutate()}
          >
            Delete card
          </button>
          <div className={dialog.footerEnd}>
            <button className={controls.ghost} type="button" onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button className={controls.primary} type="submit" disabled={busy}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
