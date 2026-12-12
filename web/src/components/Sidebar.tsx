import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, NavLink } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { useBoards, useCreateBoard } from '../hooks/useBoards';
import controls from '../styles/controls.module.css';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import styles from './Sidebar.module.css';

function BoardLinks() {
  const boards = useBoards();

  if (boards.isPending) {
    return (
      <div className={styles.skeletons} aria-busy="true" aria-label="Loading boards">
        {[72, 56, 64].map((width) => (
          <span key={width} className={controls.skeleton} style={{ width: `${width}%` }} />
        ))}
      </div>
    );
  }

  if (boards.isError) {
    return (
      <button type="button" className={styles.retry} onClick={() => void boards.refetch()}>
        Could not load boards. Retry
      </button>
    );
  }

  if (boards.data.length === 0) return <p className={styles.empty}>No boards yet</p>;

  return (
    <ul className={styles.list}>
      {boards.data.map((board) => (
        <li key={board.id}>
          <NavLink to={`/boards/${board.id}`} className={styles.item}>
            <Icon name="board" size={14} />
            <span className={styles.itemLabel}>{board.title}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function NewBoard() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const create = useCreateBoard();

  const close = () => {
    setOpen(false);
    setTitle('');
    create.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (trimmed) create.mutate({ title: trimmed }, { onSuccess: close });
  };

  if (!open) {
    return (
      <button type="button" className={styles.item} onClick={() => setOpen(true)}>
        <Icon name="plus" size={14} />
        New board
      </button>
    );
  }

  return (
    <form className={styles.newBoard} onSubmit={submit}>
      <input
        autoFocus
        className={controls.input}
        aria-label="New board title"
        placeholder="Board title"
        maxLength={120}
        value={title}
        disabled={create.isPending}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e: KeyboardEvent) => e.key === 'Escape' && close()}
        onBlur={() => title.trim() === '' && close()}
      />
      {create.isError && <p className={controls.error}>{create.error.message}</p>}
    </form>
  );
}

export function Sidebar() {
  const { user, logout } = useAuth();
  const signOut = useMutation({ mutationFn: logout });

  return (
    <aside className={styles.sidebar}>
      <Link to="/" className={styles.workspace}>
        <span className={styles.logo} aria-hidden="true">
          D
        </span>
        DevBoard
      </Link>

      <nav className={styles.section} aria-labelledby="sidebar-boards">
        <Link to="/" id="sidebar-boards" className={styles.label}>
          Boards
        </Link>
        <BoardLinks />
        <NewBoard />
      </nav>

      {user && (
        <div className={styles.footer}>
          <Avatar name={user.name} />
          <div className={styles.who}>
            <span className={styles.name}>{user.name}</span>
            <span className={styles.email}>{user.email}</span>
          </div>
          <button
            type="button"
            className={controls.iconButton}
            aria-label="Sign out"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            <Icon name="signOut" />
          </button>
        </div>
      )}
    </aside>
  );
}
