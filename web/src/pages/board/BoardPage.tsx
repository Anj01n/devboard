import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { boardsApi } from '../../api/boards';
import { ApiError } from '../../api/errors';
import { queryKeys } from '../../api/query-keys';
import { InlineCreate } from '../../components/InlineCreate';
import { InlineEdit } from '../../components/InlineEdit';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';
import { CardDialog } from './CardDialog';
import { ColumnView } from './ColumnView';
import { findCard } from './board-cache';
import { useBoardActions } from './useBoardActions';

export function BoardPage() {
  const { boardId = '' } = useParams();
  const navigate = useNavigate();
  const actions = useBoardActions(boardId);
  const [openCardId, setOpenCardId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: queryKeys.boards.detail(boardId),
    queryFn: ({ signal }) => boardsApi.get(boardId, signal),
    enabled: boardId !== '',
  });

  const rename = useMutation({ mutationFn: actions.renameBoard });
  const remove = useMutation({
    mutationFn: actions.deleteBoard,
    onSuccess: () => void navigate('/', { replace: true }),
  });

  if (query.isPending) return <p className={`${controls.muted} ${styles.state}`}>Loading board…</p>;

  if (query.isError) {
    // 404 covers both "deleted" and "not yours" — the server answers them
    // identically on purpose, so the UI cannot distinguish them either.
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className={styles.state} role="alert">
        <p className={controls.error}>
          {notFound
            ? 'This board does not exist, or you no longer have access to it.'
            : query.error.message}
        </p>
        <Link className={controls.button} to="/">
          Back to boards
        </Link>
      </div>
    );
  }

  const board = query.data;
  const isOwner = board.role === 'OWNER';
  const open = openCardId ? findCard(board, openCardId) : null;

  const confirmDelete = () => {
    if (window.confirm(`Delete the board "${board.title}" with all its columns and cards?`)) {
      remove.mutate();
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.boardHeader}>
        <h1 className={styles.boardTitle}>
          <InlineEdit
            value={board.title}
            label="board"
            // Members may work inside a board but not administer it. The server
            // enforces this; hiding the control is about not offering an action
            // that would only fail.
            editable={isOwner}
            onSave={(title) => rename.mutate(title)}
          />
        </h1>
        {isOwner && (
          <button
            type="button"
            className={controls.danger}
            disabled={remove.isPending}
            onClick={confirmDelete}
          >
            Delete board
          </button>
        )}
      </header>

      {(rename.isError || remove.isError) && (
        <p className={`${controls.error} ${styles.headerError}`} role="alert">
          {(rename.error ?? remove.error)?.message}
        </p>
      )}

      <div className={styles.columns}>
        {board.columns.map((column) => (
          <ColumnView
            key={column.id}
            column={column}
            actions={actions}
            onOpenCard={setOpenCardId}
          />
        ))}

        <InlineCreate
          className={styles.addColumn}
          triggerLabel="+ Add a column"
          placeholder="Column title"
          submitLabel="Add column"
          maxLength={80}
          onCreate={actions.createColumn}
        />
      </div>

      {open && (
        <CardDialog
          // Remounts when a different card is opened, so the form fields start
          // from that card's values instead of the previous one's.
          key={open.card.id}
          card={open.card}
          columnTitle={open.column.title}
          actions={actions}
          onClose={() => setOpenCardId(null)}
        />
      )}
    </div>
  );
}
