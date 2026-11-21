import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useBoards, useCreateBoard } from '../hooks/useBoards';
import controls from '../styles/controls.module.css';
import styles from './BoardsPage.module.css';

// Fixed locale: the UI is English, and a browser locale would mix languages on one screen.
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });

function CreateBoardForm() {
  const [title, setTitle] = useState('');
  const create = useCreateBoard();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (trimmed) create.mutate(trimmed);
  };

  return (
    <form className={styles.create} onSubmit={submit}>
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
      {create.isError && (
        <p className={controls.error} role="alert">
          {create.error.message}
        </p>
      )}
    </form>
  );
}

function SkeletonRows() {
  return (
    <div aria-busy="true" aria-label="Loading boards">
      {[48, 36, 42].map((width) => (
        <div key={width} className={styles.skeletonRow}>
          <span className={controls.skeleton} style={{ width: `${width}%`, height: 12 }} />
        </div>
      ))}
    </div>
  );
}

export function BoardsPage() {
  const boards = useBoards();

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <h1 className={styles.title}>Boards</h1>
        {boards.data && boards.data.length > 0 && (
          <span className={styles.meta}>{boards.data.length}</span>
        )}
      </header>

      <div className={styles.content}>
        {boards.isPending && <SkeletonRows />}

        {boards.isError && (
          <div className={styles.state} role="alert">
            <p className={controls.error}>{boards.error.message}</p>
            <button className={controls.button} type="button" onClick={() => void boards.refetch()}>
              Try again
            </button>
          </div>
        )}

        {boards.data?.length === 0 && (
          <section className={styles.empty}>
            <h2 className={styles.emptyTitle}>No boards yet</h2>
            <p className={controls.muted}>
              A board holds columns of cards that everyone on it sees change live.
            </p>
            <CreateBoardForm />
          </section>
        )}

        {boards.data && boards.data.length > 0 && (
          <>
            <CreateBoardForm />
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Title</th>
                  <th scope="col">Your role</th>
                  <th scope="col">Created</th>
                </tr>
              </thead>
              <tbody>
                {boards.data.map((board) => (
                  <tr key={board.id}>
                    <td>
                      <Link to={`/boards/${board.id}`} className={styles.boardLink}>
                        {board.title}
                      </Link>
                    </td>
                    <td className={styles.muted}>{board.role === 'OWNER' ? 'Owner' : 'Member'}</td>
                    <td className={styles.muted}>{dateFormat.format(new Date(board.createdAt))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}
