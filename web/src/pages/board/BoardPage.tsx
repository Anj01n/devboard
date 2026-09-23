import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { boardsApi } from '../../api/boards';
import { ApiError } from '../../api/errors';
import { queryKeys } from '../../api/query-keys';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';
import { BoardView } from './BoardView';

export function BoardPage() {
  const { boardId = '' } = useParams();

  const query = useQuery({
    queryKey: queryKeys.boards.detail(boardId),
    queryFn: ({ signal }) => boardsApi.get(boardId, signal),
    enabled: boardId !== '',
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

  return <BoardView board={query.data} />;
}
