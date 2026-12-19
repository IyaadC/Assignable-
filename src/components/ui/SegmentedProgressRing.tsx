import React from 'react';

export interface ProgressRingSegment {
  id: string;
  done: boolean;
}

interface SegmentedProgressRingProps {
  segments: ProgressRingSegment[];
  className?: string;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(3)} ${start.y.toFixed(3)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(3)} ${end.y.toFixed(3)}`;
}

/**
 * Segmented SVG progress ring adapted from 21st.dev's ShadcnTaskCard (id 53934)
 * using Assignable's Cobalt Light + Graphite Dark CSS tokens.
 */
export const SegmentedProgressRing: React.FC<SegmentedProgressRingProps> = ({
  segments,
  className = '',
}) => {
  const total = segments.length;
  const completedCount = segments.filter((s) => s.done).length;
  const isAllDone = total > 0 && completedCount === total;
  const cx = 18;
  const cy = 18;
  const r = 13.5;

  // For > 16 subtasks, use a crisp continuous progress arc so tiny gaps don't crowd.
  const useContinuousArc = total > 16;
  const circumference = 2 * Math.PI * r;
  const progressRatio = total > 0 ? completedCount / total : 0;
  const dashOffset = circumference - progressRatio * circumference;

  const slice = total > 0 ? 360 / total : 360;
  const gap = total <= 1 ? 0 : Math.min(18, Math.max(10, slice * 0.24));
  const litColorClass = isAllDone
    ? 'text-[var(--positive)]'
    : 'text-[var(--accent)]';

  return (
    <div
      className={`relative flex h-9 w-9 shrink-0 select-none items-center justify-center ${className}`}
      aria-label={`${completedCount} of ${total} tasks completed`}
    >
      <svg
        viewBox="0 0 36 36"
        className="h-9 w-9 overflow-visible"
        aria-hidden="true"
      >
        {total === 0 ? (
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="2.5"
            className="opacity-55"
          />
        ) : useContinuousArc ? (
          <>
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth="2.5"
              className="opacity-55"
            />
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 18 18)"
              className={`transition-[stroke-dashoffset,color] duration-200 ease-craft motion-reduce:transition-none ${litColorClass}`}
            />
          </>
        ) : total === 1 ? (
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className={`transition-colors duration-150 ease-craft motion-reduce:transition-none ${
              segments[0].done
                ? 'text-[var(--positive)]'
                : 'text-[var(--border-strong)] opacity-55'
            }`}
          />
        ) : (
          segments.map((seg, idx) => {
            const start = idx * slice + gap / 2;
            const end = (idx + 1) * slice - gap / 2;
            const d = describeArc(cx, cy, r, start, end);
            return (
              <path
                key={seg.id}
                d={d}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                className={`transition-colors duration-150 ease-craft motion-reduce:transition-none ${
                  seg.done
                    ? litColorClass
                    : 'text-[var(--border-strong)] opacity-55'
                }`}
              />
            );
          })
        )}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span
          className={`text-xs font-mono font-semibold leading-none tabular ${
            isAllDone
              ? 'text-[var(--positive)]'
              : 'text-[var(--text-primary)]'
          }`}
        >
          {completedCount}
        </span>
      </div>
    </div>
  );
};
