import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { analyticsApi, type BoardAnalytics } from '../../api/analytics';
import { queryKeys } from '../../api/query-keys';
import { BarList } from '../../components/charts/BarList';
import { DailyColumns } from '../../components/charts/DailyColumns';
import { formatDay } from '../../components/charts/format';
import controls from '../../styles/controls.module.css';
import styles from './Analytics.module.css';
import { useBoard } from './useBoard';

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.tile}>
      <span className={styles.tileLabel}>{label}</span>
      <span className={styles.tileValue}>{value.toLocaleString('en-GB')}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

function DailyTable({ daily }: { daily: BoardAnalytics['daily'] }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Day</th>
          <th scope="col">Created</th>
          <th scope="col">Completed</th>
        </tr>
      </thead>
      <tbody>
        {daily.map((day) => (
          <tr key={day.day}>
            <td>{formatDay(day.day)}</td>
            <td>{day.created}</td>
            <td>{day.completed}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Throughput({ analytics }: { analytics: BoardAnalytics }) {
  const [asTable, setAsTable] = useState(false);
  const { daily, doneColumn } = analytics;
  // One scale for both, so the two charts compare honestly side by side.
  const max = Math.max(...daily.flatMap((day) => [day.created, day.completed]), 1);
  const total = (key: 'created' | 'completed') => daily.reduce((sum, day) => sum + day[key], 0);

  return (
    <Section title="Created and completed · last 14 days">
      <button
        type="button"
        className={`${controls.ghost} ${styles.toggle}`}
        aria-pressed={asTable}
        onClick={() => setAsTable((value) => !value)}
      >
        {asTable ? 'Show chart' : 'Show table'}
      </button>

      {asTable ? (
        <DailyTable daily={daily} />
      ) : (
        <div className={styles.multiples}>
          <figure className={styles.figure}>
            <figcaption className={styles.caption}>
              <span>Created</span>
              <span className={styles.captionValue}>{total('created')}</span>
            </figcaption>
            <DailyColumns
              points={daily.map((day) => ({ day: day.day, value: day.created }))}
              max={max}
              tone="neutral"
              unit="created"
            />
          </figure>
          <figure className={styles.figure}>
            <figcaption className={styles.caption}>
              <span>
                Completed
                {doneColumn && <span className={styles.subtle}> into {doneColumn.title}</span>}
              </span>
              <span className={styles.captionValue}>{total('completed')}</span>
            </figcaption>
            <DailyColumns
              points={daily.map((day) => ({ day: day.day, value: day.completed }))}
              max={max}
              tone="accent"
              unit="completed"
            />
          </figure>
        </div>
      )}
    </Section>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className={styles.page} aria-busy="true" aria-label="Loading analytics">
      <div className={styles.tiles}>
        {[0, 1, 2, 3].map((tile) => (
          <div key={tile} className={styles.tile}>
            <span className={controls.skeleton} style={{ width: 96, height: 10 }} />
            <span className={controls.skeleton} style={{ width: 40, height: 20 }} />
          </div>
        ))}
      </div>
      <div className={`${controls.skeleton} ${styles.skeletonChart}`} />
    </div>
  );
}

export function AnalyticsView() {
  const board = useBoard();
  const query = useQuery({
    queryKey: queryKeys.boards.analytics(board.id),
    queryFn: ({ signal }) => analyticsApi.get(board.id, signal),
  });

  if (query.isPending) return <AnalyticsSkeleton />;
  if (query.isError) {
    return (
      <div className={styles.page} role="alert">
        <p className={controls.error}>{query.error.message}</p>
      </div>
    );
  }

  const analytics = query.data;
  const { summary, doneColumn } = analytics;
  const hasActivity = analytics.daily.some((day) => day.created > 0 || day.completed > 0);

  return (
    <div className={styles.page}>
      <div className={styles.tiles}>
        <StatTile label="Open cards" value={summary.openCards} />
        <StatTile label="Completed · 7 days" value={summary.completedLast7Days} />
        <StatTile label="Created · 7 days" value={summary.createdLast7Days} />
        <StatTile label="Active members · 7 days" value={summary.activeMembersLast7Days} />
      </div>

      {hasActivity ? (
        <Throughput analytics={analytics} />
      ) : (
        <Section title="Created and completed · last 14 days">
          <p className={styles.empty}>
            No activity in the last two weeks. Cards created, edited and moved show up here.
          </p>
        </Section>
      )}

      <div className={styles.columns2}>
        <Section title="Cards per column">
          {analytics.columns.length > 0 ? (
            <BarList
              label="Cards per column"
              items={analytics.columns.map((column) => ({
                key: column.id,
                label: column.title,
                value: column.cardCount,
                highlight: column.id === doneColumn?.id,
                note: column.id === doneColumn?.id ? '· counts as completed' : undefined,
              }))}
            />
          ) : (
            <p className={styles.empty}>This board has no columns yet.</p>
          )}
        </Section>

        <Section title="Most active · last 30 days">
          {analytics.members.length > 0 ? (
            <BarList
              label="Events per member"
              items={analytics.members.map((member) => ({
                key: member.userId ?? `deleted-${member.name}`,
                label: member.name,
                value: member.events,
                note: member.userId ? undefined : '· deleted account',
              }))}
            />
          ) : (
            <p className={styles.empty}>Nobody has changed a card in the last 30 days.</p>
          )}
        </Section>
      </div>
    </div>
  );
}
