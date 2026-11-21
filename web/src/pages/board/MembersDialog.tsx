import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { membersApi } from '../../api/members';
import { queryKeys } from '../../api/query-keys';
import type { Member } from '../../api/types';
import { useAuth } from '../../auth/useAuth';
import { Avatar } from '../../components/Avatar';
import dialog from '../../components/Dialog.module.css';
import { Icon } from '../../components/Icon';
import controls from '../../styles/controls.module.css';
import styles from './MembersDialog.module.css';

interface Props {
  boardId: string;
  isOwner: boolean;
  onClose: () => void;
}

export function MembersDialog({ boardId, isOwner, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');

  const key = queryKeys.boards.members(boardId);
  const members = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => membersApi.list(boardId, signal),
  });

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const setMembers = (change: (list: Member[]) => Member[]) =>
    queryClient.setQueryData<Member[]>(key, (list) => (list ? change(list) : list));

  const invite = useMutation({
    mutationFn: () => membersApi.invite(boardId, email),
    onSuccess: (member) => {
      setMembers((list) => [...list, member]);
      setEmail('');
    },
  });

  const remove = useMutation({
    mutationFn: (userId: string) => membersApi.remove(boardId, userId),
    onSuccess: (_, userId) => {
      if (userId === user?.id) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
        void navigate('/', { replace: true });
        return;
      }
      setMembers((list) => list.filter((m) => m.userId !== userId));
    },
  });

  const handleInvite = (event: FormEvent) => {
    event.preventDefault();
    if (email.trim()) invite.mutate();
  };

  const confirmLeave = () => {
    if (user && window.confirm('Leave this board? You will lose access to it.')) {
      remove.mutate(user.id);
    }
  };

  const error = invite.error ?? remove.error;

  return (
    <dialog ref={ref} className={dialog.dialog} aria-labelledby="members-title" onClose={onClose}>
      <header className={dialog.head}>
        <h2 id="members-title" className={dialog.title}>
          Members
        </h2>
        <button
          type="button"
          className={controls.iconButton}
          aria-label="Close"
          onClick={() => ref.current?.close()}
        >
          <Icon name="close" />
        </button>
      </header>

      <div className={dialog.body}>
        {isOwner && (
          <form className={styles.invite} onSubmit={handleInvite}>
            <input
              className={controls.input}
              type="email"
              value={email}
              placeholder="Email of a registered user"
              aria-label="Email to invite"
              required
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className={controls.primary} type="submit" disabled={invite.isPending}>
              {invite.isPending ? 'Inviting…' : 'Invite'}
            </button>
          </form>
        )}

        {error && (
          <p className={controls.alert} role="alert">
            {error.message}
          </p>
        )}

        {members.isPending && (
          <div className={styles.list} aria-busy="true" aria-label="Loading members">
            {[0, 1].map((row) => (
              <span key={row} className={`${controls.skeleton} ${styles.skeletonRow}`} />
            ))}
          </div>
        )}
        {members.isError && <p className={controls.error}>{members.error.message}</p>}

        {members.data && (
          <ul className={styles.list}>
            {members.data.map((member) => {
              const isSelf = member.userId === user?.id;
              const canRemove = isOwner && member.role === 'MEMBER';

              return (
                <li key={member.userId} className={styles.row}>
                  <Avatar name={member.name} />
                  <div className={styles.identity}>
                    <span>
                      {member.name}
                      {isSelf && <span className={controls.subtle}> · you</span>}
                    </span>
                    <span className={styles.email}>{member.email}</span>
                  </div>
                  <span className={styles.role}>
                    {member.role === 'OWNER' ? 'Owner' : 'Member'}
                  </span>
                  {canRemove && (
                    <button
                      className={controls.ghost}
                      type="button"
                      disabled={remove.isPending}
                      aria-label={`Remove ${member.name}`}
                      onClick={() => remove.mutate(member.userId)}
                    >
                      Remove
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {!isOwner && (
        <footer className={dialog.footer}>
          <button
            className={controls.danger}
            type="button"
            disabled={remove.isPending}
            onClick={confirmLeave}
          >
            Leave board
          </button>
        </footer>
      )}
    </dialog>
  );
}
