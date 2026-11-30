import type { Assignment } from '../types';

export interface DeadlineBadge {
  label: string;
  tone: 'overdue' | 'urgent' | 'soon' | 'normal' | 'none';
  sortTimestamp: number;
}

export function formatMinutes(totalMinutes: number): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  if (rounded === 0) return '0m';
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function getDeadlineBadge(
  isoDate: string | null,
  now: Date = new Date(),
): DeadlineBadge {
  if (!isoDate) {
    return {
      label: 'No deadline set',
      tone: 'none',
      sortTimestamp: Number.MAX_SAFE_INTEGER,
    };
  }

  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) {
    return {
      label: 'Invalid date',
      tone: 'none',
      sortTimestamp: Number.MAX_SAFE_INTEGER,
    };
  }

  const diffMs = target.getTime() - now.getTime();
  const absMs = Math.abs(diffMs);
  const diffHours = Math.floor(absMs / (1000 * 60 * 60));
  const diffDays = Math.floor(absMs / (1000 * 60 * 60 * 24));

  if (diffMs < 0) {
    if (diffDays >= 1) {
      return {
        label: `Overdue by ${diffDays}d`,
        tone: 'overdue',
        sortTimestamp: target.getTime(),
      };
    }
    if (diffHours >= 1) {
      return {
        label: `Overdue by ${diffHours}h`,
        tone: 'overdue',
        sortTimestamp: target.getTime(),
      };
    }
    return {
      label: 'Overdue',
      tone: 'overdue',
      sortTimestamp: target.getTime(),
    };
  }

  if (diffHours < 1) {
    const mins = Math.max(1, Math.round(absMs / 60000));
    return {
      label: `Due in ${mins}m`,
      tone: 'urgent',
      sortTimestamp: target.getTime(),
    };
  }

  if (diffHours < 24) {
    return {
      label: `Due in ${diffHours}h`,
      tone: 'urgent',
      sortTimestamp: target.getTime(),
    };
  }

  if (diffDays === 1) {
    return {
      label: 'Due tomorrow',
      tone: 'soon',
      sortTimestamp: target.getTime(),
    };
  }

  if (diffDays <= 3) {
    return {
      label: `Due in ${diffDays} days`,
      tone: 'soon',
      sortTimestamp: target.getTime(),
    };
  }

  if (diffDays <= 13) {
    return {
      label: `Due in ${diffDays} days`,
      tone: 'normal',
      sortTimestamp: target.getTime(),
    };
  }

  const weeks = Math.round(diffDays / 7);
  return {
    label: `Due in ${weeks}w`,
    tone: 'normal',
    sortTimestamp: target.getTime(),
  };
}

export function formatReadableDate(isoDate: string | null): string {
  if (!isoDate) return 'No due date set';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function toLocalDateTimeInputValue(isoDate: string | null): string {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalDateTimeInputValue(value: string): string | null {
  if (!value.trim()) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export interface LocalDateTimeParts {
  year: number;
  monthIndex: number; // 0-11
  day: number; // 1-31
  hour24: number; // 0-23
  minute: number; // 0-59
}

export function getLocalDateTimeParts(
  isoDate: string | null,
  fallbackNow: Date = new Date(),
): LocalDateTimeParts {
  const parsed = isoDate ? new Date(isoDate) : null;
  const base =
    parsed && !Number.isNaN(parsed.getTime()) ? parsed : fallbackNow;
  const isFallback = !parsed || Number.isNaN(parsed.getTime());

  return {
    year: base.getFullYear(),
    monthIndex: base.getMonth(),
    day: base.getDate(),
    hour24: isFallback ? 23 : base.getHours(),
    minute: isFallback ? 59 : base.getMinutes(),
  };
}

export function buildIsoFromLocalParts(parts: LocalDateTimeParts): string {
  const d = new Date(
    parts.year,
    parts.monthIndex,
    parts.day,
    parts.hour24,
    parts.minute,
    0,
    0,
  );
  return d.toISOString();
}

export function sortAssignmentsByDeadline(assignments: Assignment[]): Assignment[] {
  return [...assignments].sort((a, b) => {
    const aTime = getDeadlineBadge(a.deadline.isoDate).sortTimestamp;
    const bTime = getDeadlineBadge(b.deadline.isoDate).sortTimestamp;
    if (aTime !== bTime) return aTime - bTime;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}
