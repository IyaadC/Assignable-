import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface CalendarEvent {
  date: Date;
  label?: string;
}

interface DeadlineCalendarProps {
  month: Date;
  onMonthChange: (nextMonth: Date) => void;
  selected?: Date;
  onSelect: (date: Date) => void;
  weekStartsOn?: 0 | 1;
  events?: CalendarEvent[];
  quickNav?: boolean;
  className?: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_LABELS_SUN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAY_LABELS_MON = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function isSameDay(a?: Date, b?: Date): boolean {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addMonths(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function isBefore(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() < startOfDay(b).getTime();
}

function buildMonthGrid(month: Date, weekStartsOn: 0 | 1): Date[] {
  const firstOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
  const firstWeekday = firstOfMonth.getDay();
  const leading = weekStartsOn === 1 ? (firstWeekday + 6) % 7 : firstWeekday;
  const gridStart = new Date(firstOfMonth);
  gridStart.setDate(gridStart.getDate() - leading);

  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });
}

function QuickNavTooltip({
  label,
  disabled,
  children,
}: {
  label: string;
  disabled?: boolean;
  children: React.ReactElement;
}) {
  if (disabled) return children;

  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-full z-20 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--text-primary)] px-1.5 py-0.5 text-xs font-medium text-[var(--bg-surface)] origin-top scale-95 opacity-0 transition-[opacity,transform] delay-0 duration-150 ease-craft group-hover/tip:scale-100 group-hover/tip:opacity-100 group-hover/tip:delay-300 group-active/tip:opacity-0 group-active/tip:delay-0 group-active/tip:duration-0"
      >
        {label}
      </span>
    </span>
  );
}

/**
 * Keyboard-navigable month/year calendar adapted from 21st.dev's Calendar (id 31350)
 * onto Assignable's Cobalt Light + Graphite Dark tokens with zero external runtime deps.
 */
export const DeadlineCalendar: React.FC<DeadlineCalendarProps> = ({
  month: displayedMonth,
  onMonthChange,
  selected,
  onSelect,
  weekStartsOn = 0,
  events,
  quickNav = true,
  className = '',
}) => {
  const today = useMemo(() => startOfDay(new Date()), []);
  const [navView, setNavView] = useState<'days' | 'months' | 'years'>('days');
  const [direction, setDirection] = useState<1 | -1 | 0>(0);
  const [yearAnchor, setYearAnchor] = useState(() =>
    displayedMonth.getFullYear(),
  );

  const dayGridRef = useRef<HTMLDivElement | null>(null);
  const pendingFocusDateRef = useRef<Date | null>(null);

  useEffect(() => {
    if (!pendingFocusDateRef.current) return;
    const key = pendingFocusDateRef.current.toDateString();
    pendingFocusDateRef.current = null;
    (
      dayGridRef.current?.querySelector(
        `[data-date-key="${key}"]`,
      ) as HTMLElement | null
    )?.focus();
  }, [displayedMonth]);

  const setMonth = useCallback(
    (next: Date, dir: 1 | -1 | 0) => {
      setDirection(dir);
      onMonthChange(next);
    },
    [onMonthChange],
  );

  const goToMonth = (offset: number) => {
    setMonth(addMonths(displayedMonth, offset), offset >= 0 ? 1 : -1);
  };

  const openYearsView = () => {
    setYearAnchor(displayedMonth.getFullYear());
    setNavView((prev) => (prev === 'years' ? 'days' : 'years'));
  };

  const weekdayLabels =
    weekStartsOn === 1 ? WEEKDAY_LABELS_MON : WEEKDAY_LABELS_SUN;

  const grid = useMemo(
    () => buildMonthGrid(displayedMonth, weekStartsOn),
    [displayedMonth, weekStartsOn],
  );

  const weeks = useMemo(() => {
    const rows: Date[][] = [];
    for (let i = 0; i < grid.length; i += 7) {
      rows.push(grid.slice(i, i + 7));
    }
    return rows;
  }, [grid]);

  const focusableDate = useMemo(() => {
    if (selected && isSameMonth(selected, displayedMonth)) return selected;
    if (isSameMonth(today, displayedMonth)) return today;
    return new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
  }, [selected, displayedMonth, today]);

  const monthLabel = `${MONTH_NAMES[displayedMonth.getMonth()]} ${displayedMonth.getFullYear()}`;
  const slideAnimClass =
    direction === 1
      ? 'calendar-enter-next'
      : direction === -1
        ? 'calendar-enter-prev'
        : '';

  const eventFor = (date: Date): CalendarEvent | undefined =>
    events?.find((ev) => isSameDay(ev.date, date));

  return (
    <div
      data-slot="calendar"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && navView !== 'days') {
          e.preventDefault();
          e.stopPropagation();
          setNavView('days');
        }
      }}
      className={`w-full select-none rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)] p-2.5 ${className}`}
    >
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {monthLabel}
      </div>

      {/* Header: <  Month | Year  > */}
      <div className="mb-2 flex items-center justify-between gap-1">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => {
            if (navView === 'years') {
              setYearAnchor((y) => y - 12);
            } else {
              goToMonth(-1);
            }
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors duration-150 ease-craft hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <div className="flex items-center gap-0.5">
          <QuickNavTooltip label="Jump to month" disabled={!quickNav}>
            <button
              type="button"
              disabled={!quickNav}
              aria-label="Show month picker"
              onClick={() =>
                setNavView((prev) => (prev === 'months' ? 'days' : 'months'))
              }
              className={`rounded-lg px-2 py-1 text-xs font-medium tracking-tight text-[var(--text-primary)] transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                quickNav ? 'hover:bg-[var(--bg-raised)]' : ''
              } ${
                navView === 'months'
                  ? 'bg-[var(--accent-tint)] text-[var(--accent-ink)]'
                  : ''
              }`}
            >
              {MONTH_NAMES[displayedMonth.getMonth()]}
            </button>
          </QuickNavTooltip>

          <span
            aria-hidden="true"
            className="px-0.5 text-xs text-[var(--border-strong)]"
          >
            |
          </span>

          <QuickNavTooltip label="Jump to year" disabled={!quickNav}>
            <button
              type="button"
              disabled={!quickNav}
              aria-label="Show year picker"
              onClick={openYearsView}
              className={`rounded-lg px-2 py-1 text-xs font-mono font-medium tabular text-[var(--text-primary)] transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                quickNav ? 'hover:bg-[var(--bg-raised)]' : ''
              } ${
                navView === 'years'
                  ? 'bg-[var(--accent-tint)] text-[var(--accent-ink)]'
                  : ''
              }`}
            >
              {displayedMonth.getFullYear()}
            </button>
          </QuickNavTooltip>
        </div>

        <button
          type="button"
          aria-label="Next month"
          onClick={() => {
            if (navView === 'years') {
              setYearAnchor((y) => y + 12);
            } else {
              goToMonth(1);
            }
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors duration-150 ease-craft hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <div className="relative overflow-hidden">
        {navView === 'days' && (
          <div
            key={`${displayedMonth.getFullYear()}-${displayedMonth.getMonth()}`}
            className={slideAnimClass}
          >
            {/* Weekday header */}
            <div className="mb-1 grid grid-cols-7">
              {weekdayLabels.map((label, i) => (
                <div
                  key={`${label}-${i}`}
                  className="flex h-6 items-center justify-center text-xs font-medium text-[var(--text-muted)]"
                >
                  {label}
                </div>
              ))}
            </div>

            {/* ARIA day grid */}
            <div
              ref={dayGridRef}
              role="grid"
              aria-label={monthLabel}
              className="grid grid-cols-7 gap-y-0.5"
              onKeyDown={(e) => {
                const deltas: Record<string, number> = {
                  ArrowLeft: -1,
                  ArrowRight: 1,
                  ArrowUp: -7,
                  ArrowDown: 7,
                };
                const rawDate = (e.target as HTMLElement).dataset.date;
                if (!rawDate) return;

                let targetDate: Date | undefined;
                if (e.key in deltas) {
                  const current = new Date(rawDate);
                  current.setDate(current.getDate() + deltas[e.key]);
                  targetDate = current;
                } else if (e.key === 'Home' || e.key === 'End') {
                  const current = new Date(rawDate);
                  const weekday =
                    weekStartsOn === 1
                      ? (current.getDay() + 6) % 7
                      : current.getDay();
                  current.setDate(
                    current.getDate() +
                      (e.key === 'Home' ? -weekday : 6 - weekday),
                  );
                  targetDate = current;
                } else if (e.key === 'PageUp' || e.key === 'PageDown') {
                  const current = new Date(rawDate);
                  targetDate = addMonths(current, e.key === 'PageUp' ? -1 : 1);
                  const daysInTargetMonth = new Date(
                    targetDate.getFullYear(),
                    targetDate.getMonth() + 1,
                    0,
                  ).getDate();
                  targetDate.setDate(
                    Math.min(current.getDate(), daysInTargetMonth),
                  );
                }

                if (!targetDate) return;
                e.preventDefault();

                if (!isSameMonth(targetDate, displayedMonth)) {
                  pendingFocusDateRef.current = targetDate;
                  setMonth(
                    new Date(
                      targetDate.getFullYear(),
                      targetDate.getMonth(),
                      1,
                    ),
                    isBefore(targetDate, displayedMonth) ? -1 : 1,
                  );
                  return;
                }

                const key = targetDate.toDateString();
                (
                  dayGridRef.current?.querySelector(
                    `[data-date-key="${key}"]`,
                  ) as HTMLElement | null
                )?.focus();
              }}
            >
              {weeks.map((week, weekIndex) => (
                <div key={weekIndex} role="row" className="contents">
                  {week.map((date) => {
                    const outsideMonth = !isSameMonth(date, displayedMonth);
                    const isToday = isSameDay(date, today);
                    const isSelected = isSameDay(selected, date);
                    const ev = eventFor(date);

                    return (
                      <div
                        key={date.toISOString()}
                        role="gridcell"
                        aria-selected={isSelected || undefined}
                        className="relative flex h-8 items-center justify-center"
                      >
                        <button
                          type="button"
                          aria-label={date.toDateString()}
                          data-date={date.toISOString()}
                          data-date-key={date.toDateString()}
                          tabIndex={isSameDay(date, focusableDate) ? 0 : -1}
                          onClick={() => {
                            if (outsideMonth) {
                              setMonth(
                                new Date(
                                  date.getFullYear(),
                                  date.getMonth(),
                                  1,
                                ),
                                isBefore(date, displayedMonth) ? -1 : 1,
                              );
                            }
                            onSelect(date);
                          }}
                          className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-mono tabular transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                            isSelected
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shadow-[var(--accent-highlight)]'
                              : isToday
                                ? 'border border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-ink)] font-semibold hover:bg-[var(--accent-tint)]'
                                : outsideMonth
                                  ? 'text-[var(--text-muted)] opacity-45 hover:opacity-80 hover:bg-[var(--bg-raised)]'
                                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-raised)]'
                          }`}
                        >
                          {date.getDate()}
                          {ev && !isSelected && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[var(--accent)]"
                            />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {navView === 'months' && (
          <div className="calendar-enter-fade grid grid-cols-3 gap-1.5 py-1">
            {MONTH_NAMES.map((name, i) => {
              const isCurrent = i === displayedMonth.getMonth();
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setMonth(new Date(displayedMonth.getFullYear(), i, 1), 0);
                    setNavView('days');
                  }}
                  className={`flex h-9 items-center justify-center rounded-lg text-xs font-medium transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    isCurrent
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--accent-highlight)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-raised)]'
                  }`}
                >
                  {name.slice(0, 3)}
                </button>
              );
            })}
          </div>
        )}

        {navView === 'years' && (
          <div className="calendar-enter-fade py-1">
            <div className="mb-1.5 text-center text-xs font-mono tabular text-[var(--text-muted)]">
              {yearAnchor - 5}–{yearAnchor + 6}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {Array.from({ length: 12 }, (_, i) => yearAnchor - 5 + i).map(
                (year) => {
                  const isCurrent = year === displayedMonth.getFullYear();
                  return (
                    <button
                      key={year}
                      type="button"
                      onClick={() => {
                        setMonth(
                          new Date(year, displayedMonth.getMonth(), 1),
                          0,
                        );
                        setNavView('months');
                      }}
                      className={`flex h-9 items-center justify-center rounded-lg text-xs font-mono tabular font-medium transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                        isCurrent
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--accent-highlight)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-raised)]'
                      }`}
                    >
                      {year}
                    </button>
                  );
                },
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
