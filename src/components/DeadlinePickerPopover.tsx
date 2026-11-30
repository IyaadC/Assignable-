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
        className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-brand-500 dark:hover:border-brand-400 px-3 py-2 text-left text-xs transition-colors group"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Calendar className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400 shrink-0" />
          <span
            className={`truncate font-medium ${
              isoDate
                ? 'text-slate-900 dark:text-slate-100'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {isoDate ? formatReadableDate(isoDate) : 'Pick target date & time...'}
          </span>
        </span>
        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400 group-hover:underline">
          Change
        </span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Select deadline date and time"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="w-full max-w-[330px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Set Deadline
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close date picker"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 space-y-3.5">
              {/* Quick Date Shortcuts */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Today', offset: 0 },
                  { label: 'Tomorrow', offset: 1 },
                  { label: '+3 Days', offset: 3 },
                  { label: '+1 Week', offset: 7 },
                ].map((shortcut) => (
                  <button
                    key={shortcut.label}
                    type="button"
                    onClick={() => applyQuickDateOffset(shortcut.offset)}
                    className="py-1.5 px-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-brand-500 dark:hover:border-brand-400 text-[10px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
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
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {monthLabel}
                </span>
                <button
                  type="button"
                  onClick={() => stepMonth(1)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Calendar Grid */}
              <div className="space-y-1">
                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS.map((wd) => (
                    <div
                      key={wd}
                      className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 py-0.5"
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
                        className={`h-8 rounded-lg text-xs transition-colors ${
                          isSelected
                            ? 'bg-brand-400 text-slate-950 font-bold shadow-sm'
                            : isToday
                              ? 'border border-brand-500/60 text-brand-700 dark:text-brand-400 font-semibold hover:bg-brand-50 dark:hover:bg-brand-900/30'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Selector */}
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <Clock className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" />
                    Time
                  </span>

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Hour"
                      value={hour12}
                      onChange={(e) =>
                        setHour12AndMeridiem(Number(e.target.value), isPm)
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs font-bold text-slate-400">:</span>
                    <select
                      aria-label="Minute"
                      value={draft.minute}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          minute: Number(e.target.value),
                        }))
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      {Array.from({ length: 60 }, (_, m) => m).map((m) => (
                        <option key={m} value={m}>
                          {String(m).padStart(2, '0')}
                        </option>
                      ))}
                    </select>

                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                      {(['AM', 'PM'] as const).map((period) => {
                        const active = period === 'PM' ? isPm : !isPm;
                        return (
                          <button
                            key={period}
                            type="button"
                            onClick={() =>
                              setHour12AndMeridiem(hour12, period === 'PM')
                            }
                            className={`px-2 py-1 text-[11px] font-bold transition-colors ${
                              active
                                ? 'bg-brand-400 text-slate-950'
                                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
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
                        className={`py-1 rounded-md border text-[10px] font-semibold transition-colors ${
                          active
                            ? 'border-brand-500 bg-brand-100 dark:bg-brand-900/45 text-brand-800 dark:text-brand-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-brand-400'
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
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-brand-400 hover:bg-brand-500 text-slate-950 text-xs font-bold shadow-sm transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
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
