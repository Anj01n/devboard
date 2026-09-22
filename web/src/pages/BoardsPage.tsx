import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { boardsApi } from '../api/boards';
import { queryKeys } from '../api/query-keys';
import controls from '../styles/controls.module.css';
import styles from './BoardsPage.module.css';

export function BoardsPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');

  const boards = useQuery({
    queryKey: queryKeys.boards.all,
    queryFn: ({ signal }) => boardsApi.list(signal),
  });

  const create = useMutation({
    mutationFn: boardsApi.create,
    onSuccess: (board) => {
      // The list is now stale; refetch it in the background for when the user
      // comes back, and go straight into the new board — the next thing
      // anyone does with an empty board is add columns to it.
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      void navigate(`/boards/${board.id}`);
    },
  });

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = title.trim();
    if (trimmed) create.mutate(trimmed);
  }

  return (
    <main className={styles.page}>
      <div className={styles.heading}>
        <h1>Your boards</h1>
        <form className={styles.createForm} onSubmit={handleCreate}>
          <input
            className={controls.input}
            aria-label="New board title"
            placeholder="New board title"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button className={controls.primary} type="submit" disabled={create.isPending}>
            {create.isPending ? 'Creating…' : 'Create board'}
          </button>
        </form>
      </div>
      {create.isError && (
        <p className={controls.error} role="alert">
          {create.error.message}
        </p>
      )}

      {boards.isPending && <p className={controls.muted}>Loading boards…</p>}

      {boards.isError && (
        <div role="alert" className={styles.state}>
          <p className={controls.error}>{boards.error.message}</p>
          <button className={controls.button} type="button" onClick={() => void boards.refetch()}>
            Try again
          </button>
        </div>
      )}

      {boards.data?.length === 0 && (
        <p className={`${controls.muted} ${styles.state}`}>
          No boards yet. Create one above to get started.
        </p>
      )}

      {boards.data && boards.data.length > 0 && (
        <ul className={styles.grid}>
          {boards.data.map((board) => (
            <li key={board.id}>
              <Link to={`/boards/${board.id}`} className={styles.tile}>
                <span className={styles.tileTitle}>{board.title}</span>
                <span className={styles.role}>{board.role === 'OWNER' ? 'Owner' : 'Member'}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
