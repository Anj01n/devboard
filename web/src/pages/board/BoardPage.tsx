import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { boardsApi } from '../../api/boards';
import { ApiError } from '../../api/errors';
import { queryKeys } from '../../api/query-keys';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';
import { BoardShell } from './BoardShell';

/** Same geometry as the real board, so nothing jumps when the data arrives. */
function BoardSkeleton() {
  return (
    <div className={styles.page} aria-busy="true" aria-label="Loading board">
      <div className={styles.topbar}>
        <span className={controls.skeleton} style={{ width: 160, height: 12 }} />
      </div>
      <div className={styles.canvas}>
        {[[40, 56, 40], [56, 40], [40]].map((cards, column) => (
          <div key={column} className={styles.skeletonColumn}>
            <span className={controls.skeleton} style={{ width: 80, height: 12, margin: 8 }} />
            {cards.map((height, index) => (
              <span key={index} className={controls.skeleton} style={{ height }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function BoardPage() {
  const { boardId = '' } = useParams();

  const query = useQuery({
    queryKey: queryKeys.boards.detail(boardId),
    queryFn: ({ signal }) => boardsApi.get(boardId, signal),
    enabled: boardId !== '',
  });

  if (query.isPending) return <BoardSkeleton />;

  if (query.isError) {
    // The server answers "deleted" and "not yours" identically, on purpose.
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className={styles.state} role="alert">
        <h1 className={styles.stateTitle}>
          {notFound ? 'Board not available' : 'Something went wrong'}
        </h1>
        <p className={controls.muted}>
          {notFound
            ? 'It may have been deleted, or you no longer have access to it.'
            : query.error.message}
        </p>
        <Link className={controls.button} to="/">
          Back to boards
        </Link>
      </div>
    );
  }

  return <BoardShell board={query.data} />;
}
