import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Trash2,
  X,
  Check,
} from 'lucide-react';
import {
  buildIsoFromLocalParts,
  formatReadableDate,
  getLocalDateTimeParts,
  type LocalDateTimeParts,
} from '../utils/dateUtils';

interface DeadlinePickerPopoverProps {
  isoDate: string | null;
  onChange: (nextIsoDate: string | null) => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const TIME_PRESETS = [
  { label: '9:00 AM', hour24: 9, minute: 0 },
  { label: '12:00 PM', hour24: 12, minute: 0 },
  { label: '5:00 PM', hour24: 17, minute: 0 },
  { label: '11:59 PM', hour24: 23, minute: 59 },
];

export const DeadlinePickerPopover: React.FC<DeadlinePickerPopoverProps> = ({
  isoDate,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<LocalDateTimeParts>(() =>
    getLocalDateTimeParts(isoDate),
  );
  const [viewYear, setViewYear] = useState(draft.year);
  const [viewMonth, setViewMonth] = useState(draft.monthIndex);

  useEffect(() => {
    if (!isOpen) return;
    const parts = getLocalDateTimeParts(isoDate);
    setDraft(parts);
    setViewYear(parts.year);
    setViewMonth(parts.monthIndex);
  }, [isOpen, isoDate]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null }> = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const today = new Date();
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const hour12 = draft.hour24 % 12 === 0 ? 12 : draft.hour24 % 12;
  const isPm = draft.hour24 >= 12;

  const setHour12AndMeridiem = (nextHour12: number, nextIsPm: boolean) => {
    const normalized = nextHour12 % 12;
    const hour24 = nextIsPm ? normalized + 12 : normalized;
    setDraft((prev) => ({ ...prev, hour24 }));
  };

  const applyQuickDateOffset = (daysOffset: number) => {
    const target = new Date();
    target.setDate(target.getDate() + daysOffset);
    setDraft((prev) => ({
      ...prev,
      year: target.getFullYear(),
      monthIndex: target.getMonth(),
      day: target.getDate(),
    }));
    setViewYear(target.getFullYear());
    setViewMonth(target.getMonth());
  };

  const stepMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const handleApply = () => {
    onChange(buildIsoFromLocalParts(draft));
    setIsOpen(false);
  };

  const handleClear = () => {
    onChange(null);
    setIsOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="w-full h-9 flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] px-3 text-left text-xs transition-colors duration-150 ease-craft group"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Calendar className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
          <span
            className={`truncate font-medium tabular ${
              isoDate
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {isoDate ? formatReadableDate(isoDate) : 'Pick target date & time'}
          </span>
        </span>
        <span className="shrink-0 text-xs font-medium text-[var(--accent-ink)] group-hover:underline">
          Change
        </span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Select deadline date and time"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="w-full max-w-[330px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-card overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
                <h3 className="text-sm font-medium text-[var(--text-primary)]">
                  Set deadline
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                aria-label="Close date picker"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-3.5 space-y-3.5">
              {/* Quick Date Shortcuts */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Today', offset: 0 },
                  { label: 'Tomorrow', offset: 1 },
                  { label: '+3 days', offset: 3 },
                  { label: '+1 week', offset: 7 },
                ].map((shortcut) => (
                  <button
                    key={shortcut.label}
                    type="button"
                    onClick={() => applyQuickDateOffset(shortcut.offset)}
                    className="h-7 px-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-raised)] text-xs font-medium text-[var(--text-secondary)] transition-colors duration-150 ease-craft"
                  >
                    {shortcut.label}
                  </button>
                ))}
              </div>

              {/* Month Navigation */}
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => stepMonth(-1)}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-raised)] text-[var(--text-secondary)]"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                </button>
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {monthLabel}
                </span>
                <button
                  type="button"
                  onClick={() => stepMonth(1)}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-raised)] text-[var(--text-secondary)]"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Calendar Grid */}
              <div className="space-y-1">
                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS.map((wd) => (
                    <div
                      key={wd}
                      className="text-xs text-[var(--text-muted)] py-0.5"
                    >
                      {wd}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((cell, idx) => {
                    if (cell.day === null) {
                      return <div key={`empty-${idx}`} className="h-8" />;
                    }
                    const dayNum = cell.day;
                    const isSelected =
                      draft.year === viewYear &&
                      draft.monthIndex === viewMonth &&
                      draft.day === dayNum;
                    const isToday =
                      today.getFullYear() === viewYear &&
                      today.getMonth() === viewMonth &&
                      today.getDate() === dayNum;

                    return (
                      <button
                        key={dayNum}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            year: viewYear,
                            monthIndex: viewMonth,
                            day: dayNum,
                          }))
                        }
                        className={`h-8 rounded-lg font-mono tabular text-xs transition-colors duration-150 ease-craft ${
                          isSelected
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-medium'
                            : isToday
                              ? 'border border-[var(--accent-border)] text-[var(--accent-ink)] font-medium hover:bg-[var(--accent-tint)]'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-raised)]'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Selector */}
              <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                    <Clock className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                    Time
                  </span>

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Hour"
                      value={hour12}
                      onChange={(e) =>
                        setHour12AndMeridiem(Number(e.target.value), isPm)
                      }
                      className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-2 text-xs font-mono tabular text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs font-mono text-[var(--text-muted)]">:</span>
                    <select
                      aria-label="Minute"
                      value={draft.minute}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          minute: Number(e.target.value),
                        }))
                      }
                      className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-2 text-xs font-mono tabular text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    >
                      {Array.from({ length: 60 }, (_, m) => m).map((m) => (
                        <option key={m} value={m}>
                          {String(m).padStart(2, '0')}
                        </option>
                      ))}
                    </select>

                    <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] p-0.5">
                      {(['AM', 'PM'] as const).map((period) => {
                        const active = period === 'PM' ? isPm : !isPm;
                        return (
                          <button
                            key={period}
                            type="button"
                            onClick={() =>
                              setHour12AndMeridiem(hour12, period === 'PM')
                            }
                            className={`px-2 py-1 rounded text-xs font-medium transition-colors duration-150 ease-craft ${
                              active
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {period}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Common Due-Time Presets */}
                <div className="grid grid-cols-4 gap-1.5">
                  {TIME_PRESETS.map((preset) => {
                    const active =
                      draft.hour24 === preset.hour24 &&
                      draft.minute === preset.minute;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            hour24: preset.hour24,
                            minute: preset.minute,
                          }))
                        }
                        className={`h-7 rounded-md border font-mono tabular text-[11px] font-medium transition-colors duration-150 ease-craft ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-page)]">
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium text-[var(--negative)] hover:bg-[var(--negative-tint)] transition-colors duration-150 ease-craft"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                Clear
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="h-8 px-3 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  className="inline-flex items-center gap-1 h-8 px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium shadow-soft active:scale-[0.98] transition-colors duration-150 ease-craft"
                >
                  <Check className="w-4 h-4" strokeWidth={1.5} />
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
