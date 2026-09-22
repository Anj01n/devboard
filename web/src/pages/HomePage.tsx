import { useMutation, useQuery } from '@tanstack/react-query';
import { authApi } from '../api/auth';
import { boardsApi } from '../api/boards';
import { useAuth } from '../auth/useAuth';
import styles from './HomePage.module.css';

/**
 * Signed-in landing page. Its two queries run in parallel on every mount and
 * window refocus — which is also exactly the situation where an expired access
 * token produces several simultaneous 401s, and single-flight has to turn them
 * into one refresh.
 */
export function HomePage() {
  const { user, logout } = useAuth();
  const me = useQuery({ queryKey: ['me'], queryFn: ({ signal }) => authApi.me(signal) });
  const boards = useQuery({
    queryKey: ['boards'],
    queryFn: ({ signal }) => boardsApi.list(signal),
  });
  const signOut = useMutation({ mutationFn: logout });

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <span className={styles.brand}>DevBoard</span>
        <div className={styles.account}>
          <span className={styles.userName}>{user?.name}</span>
          <button
            className={styles.signOut}
            type="button"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
          >
            {signOut.isPending ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.panel} aria-labelledby="account-heading">
          <h2 id="account-heading">Account</h2>
          {me.isPending && <p className={styles.muted}>Loading…</p>}
          {me.isError && <p className={styles.error}>{me.error.message}</p>}
          {me.data && (
            <dl className={styles.details}>
              <dt>Name</dt>
              <dd>{me.data.name}</dd>
              <dt>Email</dt>
              <dd>{me.data.email}</dd>
            </dl>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="boards-heading">
          <h2 id="boards-heading">Your boards</h2>
          {boards.isPending && <p className={styles.muted}>Loading…</p>}
          {boards.isError && <p className={styles.error}>{boards.error.message}</p>}
          {boards.data?.length === 0 && <p className={styles.muted}>No boards yet.</p>}
          {boards.data && boards.data.length > 0 && (
            <ul className={styles.boardList}>
              {boards.data.map((board) => (
                <li key={board.id}>
                  <span>{board.title}</span>
                  <span className={styles.role}>{board.role.toLowerCase()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
