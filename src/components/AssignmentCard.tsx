import React from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crop,
  FileText,
  Layers,
  Trash2,
} from 'lucide-react';
import type { Assignment, BufferMultiplier } from '../types';
import { formatMinutes, getDeadlineBadge } from '../utils/dateUtils';
import { applyBufferMinutes } from '../utils/storage';

interface AssignmentCardProps {
  assignment: Assignment;
  bufferMultiplier: BufferMultiplier;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

const BADGE_CLASSES = {
  overdue:
    'border-[var(--negative-border)] bg-[var(--negative-tint)] text-[var(--negative)]',
  urgent:
    'border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning)]',
  soon:
    'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-ink)]',
  normal:
    'border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)]',
  none:
    'border-[var(--border-hairline)] bg-[var(--bg-page)] text-[var(--text-muted)]',
} as const;

const SOURCE_LABELS: Record<Assignment['sourceType'], string> = {
  pdf: 'PDF',
  docx: 'Word',
  'multi-capture': 'Stitched',
  snip: 'Snip',
  screenshot: 'Tab capture',
};

export const AssignmentCard: React.FC<AssignmentCardProps> = ({
  assignment,
  bufferMultiplier,
  onSelect,
  onDelete,
}) => {
  const badge = getDeadlineBadge(assignment.deadline.isoDate);
  const completedCount = assignment.subtasks.filter((s) => s.completed).length;
  const totalCount = assignment.subtasks.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const remainingMinutes = assignment.subtasks
    .filter((s) => !s.completed)
    .reduce((sum, s) => sum + applyBufferMinutes(s.estimatedMinutes, bufferMultiplier), 0);

  const SourceIcon =
    assignment.sourceType === 'pdf' || assignment.sourceType === 'docx'
      ? FileText
      : assignment.sourceType === 'multi-capture'
        ? Layers
        : assignment.sourceType === 'snip'
          ? Crop
          : Camera;

  const fallbackSourceLabel = SOURCE_LABELS[assignment.sourceType] ?? assignment.sourceType;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(assignment.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(assignment.id);
        }
      }}
      className="group relative rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-soft hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-colors duration-150 ease-craft cursor-pointer"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--bg-raised)] text-xs text-[var(--text-secondary)]">
              <SourceIcon className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
              {assignment.courseOrSubject ?? fallbackSourceLabel}
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-medium tabular ${
                BADGE_CLASSES[badge.tone]
              }`}
            >
              {progressPct === 100 ? 'Completed' : badge.label}
            </span>
          </div>

          <h3 className="text-sm font-medium text-[var(--text-primary)] leading-snug line-clamp-2 group-hover:text-[var(--accent-ink)] transition-colors duration-150 ease-craft">
            {assignment.assignmentTitle}
          </h3>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(assignment.id);
            }}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] opacity-60 hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--negative)] hover:bg-[var(--negative-tint)] transition-colors duration-150 ease-craft"
            aria-label={`Delete ${assignment.assignmentTitle}`}
            title="Delete assignment"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <ChevronRight
            className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors duration-150 ease-craft"
            strokeWidth={1.5}
          />
        </div>
      </div>

      {/* Progress & Remaining Time */}
      <div className="mt-3 space-y-2">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" strokeWidth={1.5} />
            <span>
              <span className="font-mono">{completedCount}/{totalCount}</span> tasks
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono">
            <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
            {remainingMinutes > 0 ? `${formatMinutes(remainingMinutes)} left` : 'All done'}
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--accent)]"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
