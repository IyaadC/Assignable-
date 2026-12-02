import React from 'react';
import {
  Camera,
  Clock,
  Crop,
  FileText,
  Layers,
  Trash2,
  ChevronRight,
  CheckCircle2,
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
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
  urgent:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
  soon:
    'bg-brand-50 text-brand-800 border-brand-300 dark:bg-brand-900/40 dark:text-brand-300 dark:border-brand-500/40',
  normal:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  none:
    'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-700/70',
} as const;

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

  const fallbackSourceLabel =
    assignment.sourceType === 'multi-capture'
      ? 'STITCHED'
      : assignment.sourceType.toUpperCase();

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
      className="group relative rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-soft hover:border-brand-500 dark:hover:border-brand-400/70 hover:shadow-card transition-all cursor-pointer"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300">
              <SourceIcon className="w-2.5 h-2.5" />
              {assignment.courseOrSubject ?? fallbackSourceLabel}
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                BADGE_CLASSES[badge.tone]
              }`}
            >
              {progressPct === 100 ? 'Completed' : badge.label}
            </span>
          </div>

          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 group-hover:text-brand-700 dark:group-hover:text-brand-400 transition-colors">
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
            className="p-1.5 rounded-lg text-slate-400 opacity-0 group-hover:opacity-100 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all"
            aria-label={`Delete ${assignment.assignmentTitle}`}
            title="Delete assignment"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-brand-500 dark:group-hover:text-brand-400 transition-colors" />
        </div>
      </div>

      {/* Progress & Remaining Time */}
      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 font-medium">
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            {completedCount}/{totalCount} subtasks
          </span>
          <span className="inline-flex items-center gap-1 font-medium">
            <Clock className="w-3 h-3 text-slate-400" />
            {remainingMinutes > 0 ? `${formatMinutes(remainingMinutes)} left` : 'All done'}
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              progressPct === 100
                ? 'bg-emerald-500'
                : 'bg-brand-500 dark:bg-brand-400'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
