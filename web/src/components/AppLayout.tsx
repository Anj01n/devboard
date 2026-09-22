import { useMutation } from '@tanstack/react-query';
import { Link, Outlet } from 'react-router';
import { useAuth } from '../auth/useAuth';
import controls from '../styles/controls.module.css';
import styles from './AppLayout.module.css';

/** Chrome shared by every signed-in page: brand, current user, sign out. */
export function AppLayout() {
  const { user, logout } = useAuth();
  const signOut = useMutation({ mutationFn: logout });

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link to="/" className={styles.brand}>
          DevBoard
        </Link>
        <div className={styles.account}>
          <span className={styles.userName}>{user?.name}</span>
          <button
            className={controls.button}
            type="button"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
          >
            {signOut.isPending ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
