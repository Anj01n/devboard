import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { membersApi } from '../../api/members';
import { queryKeys } from '../../api/query-keys';
import type { BoardDetail } from '../../api/types';
import { AvatarStack } from '../../components/Avatar';
import { Icon } from '../../components/Icon';
import { InlineEdit } from '../../components/InlineEdit';
import { Menu, MenuItem } from '../../components/Menu';
import { Tooltip } from '../../components/Tooltip';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';
import { MembersDialog } from './MembersDialog';
import { useBoardActions } from './useBoardActions';
import { useBoardRealtime, type RealtimeStatus } from './useBoardRealtime';

const realtimeLabel: Record<RealtimeStatus, string> = {
  live: 'Live',
  connecting: 'Connecting…',
  offline: 'Offline',
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

interface MembersButtonProps {
  boardId: string;
  isOwner: boolean;
  onOpen: () => void;
}

function MembersButton({ boardId, isOwner, onOpen }: MembersButtonProps) {
  const members = useQuery({
    queryKey: queryKeys.boards.members(boardId),
    queryFn: ({ signal }) => membersApi.list(boardId, signal),
  });
  const names = members.data?.map((member) => member.name) ?? [];

  return (
    <span className={styles.members}>
      {names.length > 0 && (
        <AvatarStack names={names.slice(0, 4)} label={plural(names.length, 'member')} />
      )}
      <Tooltip text={isOwner ? 'Invite people to this board' : 'See who is on this board'}>
        <button type="button" className={controls.button} onClick={onOpen}>
          Members
        </button>
      </Tooltip>
    </span>
  );
}

/** Shared by the board and analytics tabs, so switching tabs keeps one socket subscription. */
export function BoardShell({ board }: { board: BoardDetail }) {
  const navigate = useNavigate();
  const actions = useBoardActions(board.id);
  const realtime = useBoardRealtime(board.id);
  const [membersOpen, setMembersOpen] = useState(false);

  const rename = useMutation({ mutationFn: actions.renameBoard });
  const remove = useMutation({
    mutationFn: actions.deleteBoard,
    onSuccess: () => void navigate('/', { replace: true }),
  });

  const isOwner = board.role === 'OWNER';
  const cardCount = board.columns.reduce((sum, column) => sum + column.cards.length, 0);
  const error = (rename.error ?? remove.error)?.message;

  const confirmDelete = () => {
    if (window.confirm(`Delete the board "${board.title}" with all its columns and cards?`)) {
      remove.mutate();
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <nav className={styles.crumbs} aria-label="Breadcrumb">
          <Link to="/" className={styles.crumbLink}>
            Boards
          </Link>
          <Icon name="chevronRight" size={12} className={styles.crumbSeparator} />
          <h1 className={styles.boardTitle}>
            <InlineEdit
              value={board.title}
              label="board"
              // The server enforces owner-only too; hiding it avoids offering an action that fails.
              editable={isOwner}
              onSave={(title) => rename.mutate(title)}
            />
          </h1>
        </nav>

        <span className={styles.spacer} />

        <span className={styles.realtime} role="status" data-status={realtime}>
          <span className={styles.realtimeDot} aria-hidden="true" />
          {realtimeLabel[realtime]}
        </span>
        <MembersButton boardId={board.id} isOwner={isOwner} onOpen={() => setMembersOpen(true)} />
        {isOwner && (
          <Menu label="Board actions">
            <MenuItem tone="danger" onSelect={confirmDelete}>
              Delete board
            </MenuItem>
          </Menu>
        )}
      </header>

      <nav className={styles.subbar} aria-label="Board views">
        <NavLink to={`/boards/${board.id}`} end className={styles.tab}>
          Board
        </NavLink>
        <NavLink to={`/boards/${board.id}/analytics`} className={styles.tab}>
          Analytics
        </NavLink>
        <span className={styles.meta}>
          {plural(board.columns.length, 'column')} · {plural(cardCount, 'card')}
        </span>
      </nav>

      {error && (
        <p className={`${controls.alert} ${styles.banner}`} role="alert">
          {error}
        </p>
      )}

      <Outlet context={board} />

      {membersOpen && (
        <MembersDialog boardId={board.id} isOwner={isOwner} onClose={() => setMembersOpen(false)} />
      )}
    </div>
  );
}
