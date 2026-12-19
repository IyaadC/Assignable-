import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Clock, Trash2, X } from 'lucide-react';
import {
  buildIsoFromLocalParts,
  formatReadableDate,
  getLocalDateTimeParts,
  type LocalDateTimeParts,
} from '../utils/dateUtils';
import { DeadlineCalendar, type CalendarEvent } from './ui/DeadlineCalendar';
import { SegmentedTabs } from './ui/SegmentedTabs';

interface DeadlinePickerPopoverProps {
  isoDate: string | null;
  onChange: (nextIsoDate: string | null) => void;
  events?: CalendarEvent[];
}

const DATE_SHORTCUTS = [
  { label: 'Today', offset: 0 },
  { label: 'Tomorrow', offset: 1 },
  { label: '+3 days', offset: 3 },
  { label: '+1 week', offset: 7 },
];

const TIME_PRESETS = [
  { label: '9:00 AM', hour24: 9, minute: 0 },
  { label: '12:00 PM', hour24: 12, minute: 0 },
  { label: '5:00 PM', hour24: 17, minute: 0 },
  { label: '11:59 PM', hour24: 23, minute: 59 },
];

export const DeadlinePickerPopover: React.FC<DeadlinePickerPopoverProps> = ({
  isoDate,
  onChange,
  events,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<LocalDateTimeParts>(() =>
    getLocalDateTimeParts(isoDate),
  );
  const [viewMonthDate, setViewMonthDate] = useState<Date>(
    () => new Date(draft.year, draft.monthIndex, 1),
  );

  useEffect(() => {
    if (!isOpen) return;
    const parts = getLocalDateTimeParts(isoDate);
    setDraft(parts);
    setViewMonthDate(new Date(parts.year, parts.monthIndex, 1));
  }, [isOpen, isoDate]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const selectedDate = useMemo(
    () => new Date(draft.year, draft.monthIndex, draft.day),
    [draft.year, draft.monthIndex, draft.day],
  );

  const hour12 = draft.hour24 % 12 === 0 ? 12 : draft.hour24 % 12;
  const isPm = draft.hour24 >= 12;

  const setHour12AndMeridiem = (nextHour12: number, nextIsPm: boolean) => {
    const normalized = nextHour12 % 12;
    const hour24 = nextIsPm ? normalized + 12 : normalized;
    setDraft((prev) => ({ ...prev, hour24 }));
  };

  const isShortcutActive = (daysOffset: number): boolean => {
    const target = new Date();
    target.setDate(target.getDate() + daysOffset);
    return (
      draft.year === target.getFullYear() &&
      draft.monthIndex === target.getMonth() &&
      draft.day === target.getDate()
    );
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
    setViewMonthDate(new Date(target.getFullYear(), target.getMonth(), 1));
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
        className="w-full h-9 flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] px-3 text-left text-xs transition-colors duration-150 ease-craft group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
                className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                aria-label="Close date picker"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-3.5 space-y-3">
              {/* Quick Date Shortcuts */}
              <div className="grid grid-cols-4 gap-1.5">
                {DATE_SHORTCUTS.map((shortcut) => {
                  const active = isShortcutActive(shortcut.offset);
                  return (
                    <button
                      key={shortcut.label}
                      type="button"
                      onClick={() => applyQuickDateOffset(shortcut.offset)}
                      className={`h-7 px-1 rounded-md border text-xs font-medium transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-ink)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {shortcut.label}
                    </button>
                  );
                })}
              </div>

              {/* Keyboard-Navigable Calendar (adapted from 21st.dev id 31350) */}
              <DeadlineCalendar
                month={viewMonthDate}
                onMonthChange={setViewMonthDate}
                selected={selectedDate}
                events={events}
                onSelect={(date) =>
                  setDraft((prev) => ({
                    ...prev,
                    year: date.getFullYear(),
                    monthIndex: date.getMonth(),
                    day: date.getDate(),
                  }))
                }
              />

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
                      className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-2 text-xs font-mono tabular text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
                      className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-2 text-xs font-mono tabular text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      {Array.from({ length: 60 }, (_, m) => m).map((m) => (
                        <option key={m} value={m}>
                          {String(m).padStart(2, '0')}
                        </option>
                      ))}
                    </select>

                    <SegmentedTabs<'AM' | 'PM'>
                      value={isPm ? 'PM' : 'AM'}
                      onValueChange={(period) =>
                        setHour12AndMeridiem(hour12, period === 'PM')
                      }
                      size="xs"
                      surface="page"
                      tone="accent"
                      ariaLabel="AM or PM"
                      options={[
                        { value: 'AM', label: 'AM' },
                        { value: 'PM', label: 'PM' },
                      ]}
                    />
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
                        className={`h-7 rounded-md border font-mono tabular text-xs font-medium transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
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
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium text-[var(--negative)] hover:bg-[var(--negative-tint)] transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                Clear
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="h-8 px-3 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  className="btn-primary inline-flex items-center gap-1 h-8 px-3.5 rounded-lg text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
