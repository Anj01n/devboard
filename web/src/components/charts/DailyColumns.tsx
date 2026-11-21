import { useLayoutEffect, useRef, useState } from 'react';
import styles from './Charts.module.css';
import { formatDay } from './format';

export interface DailyPoint {
  day: string;
  value: number;
}

interface Props {
  points: DailyPoint[];
  /** Shared across small multiples, so their heights compare honestly. */
  max: number;
  tone: 'neutral' | 'accent';
  /** What one unit is, for the tooltip: "created", "completed". */
  unit: string;
}

const HEIGHT = 120;
const AXIS = 20;
const BAR_MAX = 20;
const RADIUS = 4;
const TOP = 12;

/** Rounded at the data end, square at the baseline. */
function columnPath(x: number, width: number, top: number, base: number): string {
  const r = Math.min(RADIUS, width / 2, base - top);
  return [
    `M${x},${base}`,
    `V${top + r}`,
    `Q${x},${top} ${x + r},${top}`,
    `H${x + width - r}`,
    `Q${x + width},${top} ${x + width},${top + r}`,
    `V${base}`,
    'Z',
  ].join(' ');
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}

export function DailyColumns({ points, max, tone, unit }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const base = HEIGHT - AXIS;
  const slot = points.length > 0 ? width / points.length : 0;
  const barWidth = Math.min(BAR_MAX, Math.max(slot - 4, 2));
  const scale = (value: number) => (value / Math.max(max, 1)) * (base - TOP);
  const hovered = active === null ? null : points[active];

  return (
    <div ref={ref} className={styles.daily} onPointerLeave={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="presentation" className={styles.dailySvg}>
          <line x1={0} x2={width} y1={TOP + 0.5} y2={TOP + 0.5} className={styles.grid} />
          <text x={width} y={TOP - 3} textAnchor="end" className={styles.tick}>
            {Math.max(max, 1)}
          </text>
          <line x1={0} x2={width} y1={base + 0.5} y2={base + 0.5} className={styles.axis} />

          {points.map((point, index) => {
            const x = index * slot + (slot - barWidth) / 2;
            const height = scale(point.value);
            return (
              <g key={point.day}>
                {height > 0 && (
                  <path
                    d={columnPath(x, barWidth, base - height, base)}
                    className={styles.column}
                    data-tone={tone}
                    data-dim={active !== null && active !== index ? true : undefined}
                  />
                )}
                {/* The whole slot is the hit target, not the thin column. */}
                <rect
                  x={index * slot}
                  y={0}
                  width={slot}
                  height={base}
                  fill="transparent"
                  onPointerEnter={() => setActive(index)}
                />
              </g>
            );
          })}

          {[0, points.length - 1].map((index) => {
            const point = points[index];
            if (!point) return null;
            const anchor = index === 0 ? 'start' : 'end';
            return (
              <text
                key={point.day}
                x={index === 0 ? 0 : width}
                y={HEIGHT - 4}
                textAnchor={anchor}
                className={styles.tick}
              >
                {formatDay(point.day)}
              </text>
            );
          })}
        </svg>
      )}

      {hovered && active !== null && (
        <div
          className={styles.tooltip}
          style={{ left: Math.min(Math.max(active * slot + slot / 2, 48), width - 48) }}
          aria-hidden="true"
        >
          <span>
            <strong>{hovered.value}</strong> {unit}
          </span>
          <span className={styles.tooltipDay}>{formatDay(hovered.day)}</span>
        </div>
      )}
    </div>
  );
}
