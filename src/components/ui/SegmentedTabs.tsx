import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export type SegmentedTone = 'surface' | 'accent';
export type SegmentedSize = 'xs' | 'sm';

export interface SegmentedTabOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number | string }>;
  activeTone?: SegmentedTone;
  ariaLabel?: string;
  title?: string;
}

export interface SegmentedTabsProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<SegmentedTabOption<T>>;
  size?: SegmentedSize;
  /** Default active pill style when an option does not override `activeTone`. */
  tone?: SegmentedTone;
  /** Container background style matching the surrounding surface. */
  surface?: 'page' | 'surface';
  ariaLabel: string;
  className?: string;
}

interface PillRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Animated segmented switcher adapted from 21st.dev's Segmented Tabs (id 26923).
 * Uses measured element rects for a sliding active indicator, fluid hover pill,
 * zero-jitter stacked labels, and Left/Right arrow keyboard navigation.
 */
export function SegmentedTabs<T extends string>({
  value,
  onValueChange,
  options,
  size = 'sm',
  tone = 'accent',
  surface = 'page',
  ariaLabel,
  className = '',
}: SegmentedTabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [rects, setRects] = useState<Record<number, PillRect>>({});
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const selectedIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const activeOption = options[selectedIdx];
  const resolvedTone = activeOption?.activeTone ?? tone;

  const measureTabs = useCallback(() => {
    const container = listRef.current;
    if (!container) return;

    const next: Record<number, PillRect> = {};
    options.forEach((_, idx) => {
      const btn = tabRefs.current[idx];
      if (!btn || btn.offsetWidth === 0) return;
      next[idx] = {
        left: btn.offsetLeft,
        top: btn.offsetTop,
        width: btn.offsetWidth,
        height: btn.offsetHeight,
      };
    });

    setRects((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (
        prevKeys.length === nextKeys.length &&
        nextKeys.every((k) => {
          const idx = Number(k);
          const a = prev[idx];
          const b = next[idx];
          return (
            a &&
            a.left === b.left &&
            a.top === b.top &&
            a.width === b.width &&
            a.height === b.height
          );
        })
      ) {
        return prev;
      }
      return next;
    });
  }, [options]);

  useLayoutEffect(() => {
    measureTabs();
  }, [measureTabs, value, size]);

  useEffect(() => {
    const container = listRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measureTabs());
    observer.observe(container);
    tabRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [measureTabs, options.length]);

  const selectedRect = rects[selectedIdx] ?? null;
  const hoverRect =
    hoveredIdx !== null && hoveredIdx !== selectedIdx
      ? rects[hoveredIdx] ?? null
      : null;

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (options.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % options.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + options.length) % options.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = options.length - 1;
    }
    if (nextIdx === null) return;
    e.preventDefault();
    onValueChange(options[nextIdx].value);
    tabRefs.current[nextIdx]?.focus();
  };

  const containerSurfaceClass =
    surface === 'surface' ? 'bg-[var(--bg-surface)]' : 'bg-[var(--bg-page)]';

  const tabSizeClass =
    size === 'xs' ? 'h-6 px-2 gap-1 text-xs' : 'h-7 px-2.5 gap-1.5 text-xs';

  const activePillClass =
    resolvedTone === 'accent'
      ? 'bg-[var(--accent)] shadow-[var(--accent-highlight)]'
      : 'bg-[var(--bg-raised)] border border-[var(--border-hairline)] shadow-[var(--surface-highlight)]';

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      onMouseLeave={() => setHoveredIdx(null)}
      className={`relative inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-hairline)] p-0.5 select-none ${containerSurfaceClass} ${className}`}
    >
      {/* Fluid hover highlight for inactive tabs */}
      {hoverRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 rounded-md bg-[var(--bg-raised)] opacity-80 transition-[transform,width,height,opacity] duration-150 ease-craft"
          style={{
            transform: `translate3d(${hoverRect.left}px, ${hoverRect.top}px, 0)`,
            width: `${hoverRect.width}px`,
            height: `${hoverRect.height}px`,
          }}
        />
      )}

      {/* Sliding active indicator pill */}
      {selectedRect && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 left-0 rounded-md transition-[transform,width,height,background-color,opacity] duration-200 ease-craft ${activePillClass} ${
            hoverRect ? 'opacity-90' : 'opacity-100'
          }`}
          style={{
            transform: `translate3d(${selectedRect.left}px, ${selectedRect.top}px, 0)`,
            width: `${selectedRect.width}px`,
            height: `${selectedRect.height}px`,
          }}
        />
      )}

      {options.map((opt, idx) => {
        const isSelected = opt.value === value;
        const Icon = opt.icon;
        const optTone = opt.activeTone ?? tone;
        const fallbackActiveBg =
          !selectedRect && isSelected
            ? optTone === 'accent'
              ? 'bg-[var(--accent)]'
              : 'bg-[var(--bg-raised)]'
            : '';

        const textColorClass = isSelected
          ? optTone === 'accent'
            ? 'text-[var(--accent-fg)]'
            : 'text-[var(--text-primary)]'
          : hoveredIdx === idx
            ? 'text-[var(--text-primary)]'
            : 'text-[var(--text-muted)]';

        return (
          <button
            key={opt.value}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-label={opt.ariaLabel}
            title={opt.title}
            tabIndex={isSelected ? 0 : -1}
            onMouseEnter={() => setHoveredIdx(idx)}
            onFocus={() => setHoveredIdx(null)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            onClick={() => onValueChange(opt.value)}
            className={`relative z-10 inline-flex items-center justify-center rounded-md cursor-pointer transition-colors duration-150 ease-craft ${tabSizeClass} ${fallbackActiveBg} ${textColorClass}`}
          >
            {Icon && (
              <Icon
                className="w-3.5 h-3.5 shrink-0"
                strokeWidth={isSelected ? 1.85 : 1.5}
              />
            )}
            {/* Invisible bold sizer prevents label reflow when selection changes */}
            <span className="inline-grid whitespace-nowrap">
              <span
                aria-hidden="true"
                className="col-start-1 row-start-1 invisible font-semibold"
              >
                {opt.label}
              </span>
              <span
                className={`col-start-1 row-start-1 ${
                  isSelected ? 'font-semibold' : 'font-medium'
                }`}
              >
                {opt.label}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
