import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';

interface DurationRulerProps {
  /** Committed integer duration in minutes (used when idle/interactive). */
  value: number;
  /** Optional continuous position in minutes (e.g., remainingSeconds / 60 while running). */
  displayPositionMinutes?: number;
  min?: number;
  max?: number;
  /** Step increment when scrolling with mouse wheel / trackpad (defaults to 5). */
  wheelStep?: number;
  /** Highlights ruler & renders confirm/revert tick buttons for pending edits. */
  dirty?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
  onChange: (nextMinutes: number) => void;
  disabled?: boolean;
  compact?: boolean;
  label?: string;
  className?: string;
}

/**
 * Interactive draggable, trackpad/wheel-scrollable, and arrow-key minute ruler
 * adapted from 21st.dev's Countdown Timer (id 38214 by ebnsina) for Assignable.
 */
export const DurationRuler: React.FC<DurationRulerProps> = ({
  value,
  displayPositionMinutes,
  min = 1,
  max = 180,
  wheelStep = 5,
  dirty = false,
  onConfirm,
  onCancel,
  onChange,
  disabled = false,
  compact = false,
  label = 'Duration in minutes',
  className = '',
}) => {
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const [rulerWidth, setRulerWidth] = useState(280);
  const [dragging, setDragging] = useState(false);
  const [livePosition, setLivePosition] = useState(value);
  const dragOriginXRef = useRef(0);
  const dragOriginValRef = useRef(value);
  const liveRef = useRef(value);
  const wheelRemainderRef = useRef(0);

  const clampInt = useCallback(
    (raw: number) => Math.max(min, Math.min(max, Math.round(raw))),
    [min, max],
  );

  useEffect(() => {
    const el = rulerRef.current;
    if (!el) return;
    if (el.clientWidth > 0) setRulerWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width > 0) {
        setRulerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const tickGap = Math.max(compact ? 11 : 13, rulerWidth / 34);
  const effectivePosition = dragging
    ? livePosition
    : displayPositionMinutes !== undefined
      ? Math.max(0, Math.min(max, displayPositionMinutes))
      : value;

  const commitValue = useCallback(
    (nextRaw: number) => {
      const clamped = clampInt(nextRaw);
      if (clamped !== value) {
        onChange(clamped);
      }
    },
    [clampInt, onChange, value],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore outside browser pointer-capture environments
    }
    setDragging(true);
    dragOriginXRef.current = e.clientX;
    dragOriginValRef.current = value;
    liveRef.current = value;
    setLivePosition(value);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    const deltaMinutes = (e.clientX - dragOriginXRef.current) / tickGap;
    const next = Math.max(min, Math.min(max, dragOriginValRef.current - deltaMinutes));
    liveRef.current = next;
    setLivePosition(next);
    const snapped = clampInt(next);
    if (snapped !== value) {
      onChange(snapped);
    }
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    if (e) {
      const movedPx = Math.abs(e.clientX - dragOriginXRef.current);
      if (movedPx < 4 && rulerRef.current) {
        const rect = rulerRef.current.getBoundingClientRect();
        if (rect.width > 0) {
          const centerX = rect.left + rect.width / 2;
          const clickedOffsetMinutes = (e.clientX - centerX) / tickGap;
          commitValue(dragOriginValRef.current + clickedOffsetMinutes);
          return;
        }
      }
    }
    commitValue(liveRef.current);
  };

  // Mouse wheel & trackpad scrolling steps in clean multiples of `wheelStep` (default 5 min)
  useEffect(() => {
    const el = rulerRef.current;
    if (!el) return;

    const stepMultiple = (dir: 1 | -1) => {
      const safeStep = Math.max(1, wheelStep);
      const minMultiple = Math.min(
        max,
        Math.max(min, Math.ceil(min / safeStep) * safeStep),
      );
      if (dir > 0) {
        const nextUp = Math.floor(value / safeStep) * safeStep + safeStep;
        commitValue(Math.min(max, Math.max(minMultiple, nextUp)));
      } else {
        const nextDown = Math.ceil(value / safeStep) * safeStep - safeStep;
        commitValue(Math.max(minMultiple, nextDown));
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (disabled) return;
      e.preventDefault();
      if (document.activeElement !== el) {
        el.focus({ preventScroll: true });
      }

      // Horizontal swipe right = +step; vertical mouse wheel up (-deltaY) = +step
      const dominantDelta =
        Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
      if (dominantDelta === 0) return;

      // Discrete mouse wheel notches jump 1 multiple-of-5 step per notch;
      // fine trackpad gestures accumulate until crossing the notch threshold.
      if (Math.abs(dominantDelta) >= 40) {
        wheelRemainderRef.current = 0;
        stepMultiple(dominantDelta > 0 ? 1 : -1);
        return;
      }

      wheelRemainderRef.current += dominantDelta;
      if (Math.abs(wheelRemainderRef.current) >= 40) {
        const dir: 1 | -1 = wheelRemainderRef.current > 0 ? 1 : -1;
        wheelRemainderRef.current -= dir * 40;
        stepMultiple(dir);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [disabled, value, min, max, wheelStep, commitValue]);

  // Allow Enter/Escape to confirm or revert pending scroll/drag edits even if focus wasn't clicked first
  useEffect(() => {
    if (!dirty || disabled || (!onConfirm && !onCancel)) return;
    const onWindowKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'Enter' && onConfirm) {
        e.preventDefault();
        e.stopPropagation();
        onConfirm();
      } else if (e.key === 'Escape' && onCancel) {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onWindowKeyDown, { capture: true });
    return () =>
      window.removeEventListener('keydown', onWindowKeyDown, { capture: true });
  }, [dirty, disabled, onConfirm, onCancel]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'Enter' && dirty && onConfirm) {
      e.preventDefault();
      onConfirm();
      return;
    }
    if (e.key === 'Escape' && dirty && onCancel) {
      e.preventDefault();
      onCancel();
      return;
    }
    const deltas: Record<string, number> = {
      ArrowRight: 1,
      ArrowUp: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
      PageUp: 5,
      PageDown: -5,
    };
    if (e.key === 'Home') {
      e.preventDefault();
      commitValue(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitValue(max);
    } else if (deltas[e.key] !== undefined) {
      e.preventDefault();
      commitValue(value + deltas[e.key]);
    }
  };

  const visibleStart = Math.max(0, Math.floor(effectivePosition - 24));
  const visibleEnd = Math.min(max, Math.ceil(effectivePosition + 24));
  const visibleTicks = useMemo(() => {
    const items: number[] = [];
    for (let i = visibleStart; i <= visibleEnd; i += 1) {
      items.push(i);
    }
    return items;
  }, [visibleStart, visibleEnd]);

  const heightClass = compact ? 'h-10' : 'h-11';

  return (
    <div className={`space-y-1 ${className}`}>
      <div
        ref={rulerRef}
        role="slider"
        draggable={false}
        onDragStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Math.round(effectivePosition)}
        aria-valuetext={`${Math.round(effectivePosition)} minutes`}
        aria-disabled={disabled || undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => handlePointerUp()}
        onKeyDown={handleKeyDown}
        className={`relative w-full overflow-hidden rounded-lg border bg-[var(--bg-page)] select-none touch-none ${heightClass} ${
          disabled
            ? 'border-[var(--border-hairline)] opacity-75 cursor-default'
            : dragging || dirty
              ? 'border-[var(--accent)] ring-2 ring-[var(--accent-tint)] cursor-grab'
              : 'border-[var(--border-hairline)] cursor-grab hover:border-[var(--border-strong)]'
        } ${dragging ? '!cursor-grabbing' : ''}`}
        title={
          disabled
            ? 'Pause or reset timer to drag duration'
            : 'Drag, click, scroll, or use arrow keys to adjust minutes'
        }
      >
        {/* Sliding tick track anchored at center needle (50%) */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-1/2 pointer-events-none"
          style={{
            transform: `translate3d(${-effectivePosition * tickGap}px, 0, 0)`,
            transition: dragging
              ? 'none'
              : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {visibleTicks.map((tick) => {
            const isMajor = tick % 5 === 0;
            const isLit = tick <= effectivePosition + 0.001;
            return (
              <span
                key={tick}
                className="absolute bottom-0 flex flex-col items-center -translate-x-1/2"
                style={{ left: `${tick * tickGap}px` }}
              >
                {isMajor && (
                  <span
                    className={`mb-0.5 text-xs font-mono tabular leading-none ${
                      isLit
                        ? 'text-[var(--accent-ink)] font-medium'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {tick}
                  </span>
                )}
                <span
                  className={`w-[1.5px] rounded-t-full ${
                    isMajor ? (compact ? 'h-3' : 'h-3.5') : compact ? 'h-1.5' : 'h-2'
                  } ${
                    isLit
                      ? 'bg-[var(--accent)]'
                      : 'bg-[var(--border-strong)]'
                  }`}
                />
              </span>
            );
          })}
        </div>

        {/* Center active indicator needle */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-[var(--accent)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-2 h-1.5 rounded-b-sm bg-[var(--accent)]"
        />

        {/* Soft edge fade masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-[var(--bg-page)] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[var(--bg-page)] to-transparent"
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-xs font-mono tabular text-[var(--text-muted)] px-0.5">
        <span className="truncate">
          {disabled
            ? 'Pause or reset to drag duration'
            : dirty
              ? 'Enter or tick to confirm · Esc to cancel'
              : 'Drag, click, or scroll ruler'}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={dirty ? 'text-[var(--accent-ink)] font-semibold' : ''}>
            {Math.max(min, Math.round(effectivePosition))} min
          </span>
          {dirty && onCancel && !disabled && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Revert duration change"
              title="Revert"
              className="inline-flex items-center justify-center w-5 h-5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
            >
              <X className="w-3 h-3" strokeWidth={2} />
            </button>
          )}
          {dirty && onConfirm && !disabled && (
            <button
              type="button"
              onClick={onConfirm}
              aria-label="Confirm duration"
              title="Confirm timer duration"
              className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 active:scale-[0.95] transition-[opacity,transform] duration-150 ease-craft"
            >
              <Check className="w-3 h-3" strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
