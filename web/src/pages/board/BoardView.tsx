import { DndContext, DragOverlay } from '@dnd-kit/core';
import { horizontalListSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { membersApi } from '../../api/members';
import { queryKeys } from '../../api/query-keys';
import type { BoardDetail } from '../../api/types';
import { AvatarStack } from '../../components/Avatar';
import { Icon } from '../../components/Icon';
import { InlineCreate } from '../../components/InlineCreate';
import { InlineEdit } from '../../components/InlineEdit';
import { Menu, MenuItem } from '../../components/Menu';
import controls from '../../styles/controls.module.css';
import styles from './Board.module.css';
import { CardDialog } from './CardDialog';
import { CardItem } from './CardItem';
import { MembersDialog } from './MembersDialog';
import { findCard } from './board-cache';
import { SortableColumn } from './SortableColumn';
import { useBoardActions } from './useBoardActions';
import { useBoardDnd } from './useBoardDnd';
import { useBoardRealtime, type RealtimeStatus } from './useBoardRealtime';

const realtimeLabel: Record<RealtimeStatus, string> = {
  live: 'Live',
  connecting: 'Connecting…',
  offline: 'Offline',
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function MembersButton({ boardId, onOpen }: { boardId: string; onOpen: () => void }) {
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
      <button type="button" className={controls.button} onClick={onOpen}>
        Members
      </button>
    </span>
  );
}

/** Split from BoardPage so the hooks below run unconditionally. */
export function BoardView({ board }: { board: BoardDetail }) {
  const navigate = useNavigate();
  const actions = useBoardActions(board.id);
  const dnd = useBoardDnd(board);
  const realtime = useBoardRealtime(board.id);
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [membersOpen, setMembersOpen] = useState(false);

  const rename = useMutation({ mutationFn: actions.renameBoard });
  const remove = useMutation({
    mutationFn: actions.deleteBoard,
    onSuccess: () => void navigate('/', { replace: true }),
  });

  const view = dnd.view;
  const isOwner = view.role === 'OWNER';
  const open = openCardId ? findCard(view, openCardId) : null;
  const cardCount = view.columns.reduce((sum, column) => sum + column.cards.length, 0);
  const error = dnd.error ?? (rename.error ?? remove.error)?.message;

  const confirmDelete = () => {
    if (window.confirm(`Delete the board "${view.title}" with all its columns and cards?`)) {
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
              value={view.title}
              label="board"
              // The server enforces owner-only too; hiding it avoids offering an action that fails.
              editable={isOwner}
              onSave={(title) => rename.mutate(title)}
            />
          </h1>
        </nav>
        <span className={styles.meta}>
          {plural(view.columns.length, 'column')} · {plural(cardCount, 'card')}
        </span>

        <span className={styles.spacer} />

        <span className={styles.realtime} role="status" data-status={realtime}>
          <span className={styles.realtimeDot} aria-hidden="true" />
          {realtimeLabel[realtime]}
        </span>
        <MembersButton boardId={view.id} onOpen={() => setMembersOpen(true)} />
        {isOwner && (
          <Menu label="Board actions">
            <MenuItem tone="danger" onSelect={confirmDelete}>
              Delete board
            </MenuItem>
          </Menu>
        )}
      </header>

      {error && (
        <p className={`${controls.alert} ${styles.banner}`} role="alert">
          {error}
        </p>
      )}

      <DndContext
        sensors={dnd.sensors}
        collisionDetection={dnd.collisionDetection}
        accessibility={{ announcements: dnd.announcements }}
        {...dnd.handlers}
      >
        <SortableContext
          items={view.columns.map((column) => column.id)}
          strategy={horizontalListSortingStrategy}
        >
          <div className={styles.canvas}>
            {view.columns.map((column) => (
              <SortableColumn
                key={column.id}
                column={column}
                actions={actions}
                onOpenCard={setOpenCardId}
              />
            ))}

            <InlineCreate
              className={styles.addColumn}
              variant="outlined"
              triggerLabel="Add column"
              placeholder="Column title"
              submitLabel="Add column"
              maxLength={80}
              onCreate={actions.createColumn}
            />
          </div>
        </SortableContext>

        {/* Outside the scrolling canvas, so the lifted card is never clipped by it. */}
        <DragOverlay>
          {dnd.activeCard ? (
            <div className={`${styles.card} ${styles.overlayCard}`}>
              <CardItem card={dnd.activeCard} />
            </div>
          ) : dnd.activeColumn ? (
            <div className={styles.overlayColumn}>
              <span>{dnd.activeColumn.title}</span>
              <span className={styles.count}>{dnd.activeColumn.cards.length}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {open && (
        <CardDialog
          // Remounts per card, so the form starts from that card's values.
          key={open.card.id}
          card={open.card}
          columnTitle={open.column.title}
          actions={actions}
          onClose={() => setOpenCardId(null)}
        />
      )}

      {membersOpen && (
        <MembersDialog boardId={view.id} isOwner={isOwner} onClose={() => setMembersOpen(false)} />
      )}
    </div>
  );
}
