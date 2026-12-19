import React, { useId, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  CircleDot,
  Clock,
  Crop,
  FileText,
  Layers,
  Trash2,
} from 'lucide-react';
import type { Assignment, BufferMultiplier, Subtask } from '../types';
import { formatMinutes, getDeadlineBadge } from '../utils/dateUtils';
import { applyBufferMinutes } from '../utils/storage';
import { AnimatedCheckbox, AnimatedStrikeText } from './ui/ChecklistPrimitives';
import { SegmentedProgressRing } from './ui/SegmentedProgressRing';

interface AssignmentCardProps {
  assignment: Assignment;
  bufferMultiplier: BufferMultiplier;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleSubtask?: (assignmentId: string, subtaskId: string) => void;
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

const PRIORITY_LABELS: Record<Subtask['priority'], string> = {
  'extra-high': 'Extra high',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const MAX_STAGGER_INDEX = 6;

export const AssignmentCard: React.FC<AssignmentCardProps> = ({
  assignment,
  bufferMultiplier,
  onSelect,
  onDelete,
  onToggleSubtask,
}) => {
  const uid = useId().replace(/:/g, '');
  const [isExpanded, setIsExpanded] = useState(false);
  const [hoveredSubtaskId, setHoveredSubtaskId] = useState<string | null>(null);

  const badge = getDeadlineBadge(assignment.deadline.isoDate);
  const completedCount = assignment.subtasks.filter((s) => s.completed).length;
  const totalCount = assignment.subtasks.length;
  const remainingCount = totalCount - completedCount;
  const isAllDone = totalCount > 0 && remainingCount === 0;

  const remainingMinutes = useMemo(
    () =>
      assignment.subtasks
        .filter((s) => !s.completed)
        .reduce(
          (sum, s) => sum + applyBufferMinutes(s.estimatedMinutes, bufferMultiplier),
          0,
        ),
    [assignment.subtasks, bufferMultiplier],
  );

  const segments = useMemo(
    () =>
      assignment.subtasks.map((s) => ({
        id: s.id,
        done: s.completed,
      })),
    [assignment.subtasks],
  );

  const hoveredSubtask = useMemo(
    () =>
      hoveredSubtaskId
        ? assignment.subtasks.find((s) => s.id === hoveredSubtaskId) ?? null
        : null,
    [assignment.subtasks, hoveredSubtaskId],
  );

  const SourceIcon =
    assignment.sourceType === 'pdf' || assignment.sourceType === 'docx'
      ? FileText
      : assignment.sourceType === 'multi-capture'
        ? Layers
        : assignment.sourceType === 'snip'
          ? Crop
          : Camera;

  const fallbackSourceLabel =
    SOURCE_LABELS[assignment.sourceType] ?? assignment.sourceType;

  const UrgencyIcon = isAllDone
    ? CheckCircle2
    : badge.tone === 'overdue'
      ? AlertCircle
      : badge.tone === 'urgent'
        ? Clock
        : badge.tone === 'soon'
          ? CircleDot
          : CircleDashed;

  const toggleExpanded = () => {
    setIsExpanded((prev) => {
      if (prev) setHoveredSubtaskId(null);
      return !prev;
    });
  };

  return (
    <div
      onKeyDown={(e) => {
        if (e.key === 'Escape' && isExpanded) {
          setIsExpanded(false);
          setHoveredSubtaskId(null);
        }
      }}
      className="group/card rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-raised)] p-1 transition-[border-color,box-shadow] duration-150 ease-craft hover:border-[var(--accent-border)] hover:shadow-card"
    >
      {/* Elevated Inner Surface */}
      <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-soft">
        {/* Header Row */}
        <div className="flex items-start gap-3 px-3.5 py-3">
          <button
            type="button"
            onClick={toggleExpanded}
            aria-expanded={isExpanded}
            aria-controls={`ac-body-${uid}`}
            aria-label={
              isExpanded
                ? `Collapse tasks for ${assignment.assignmentTitle}`
                : `Preview tasks for ${assignment.assignmentTitle}`
            }
            title={isExpanded ? 'Hide task preview' : 'Preview subtasks'}
            className="mt-0.5 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <SegmentedProgressRing segments={segments} />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-1.5">
              <button
                type="button"
                onClick={() => onSelect(assignment.id)}
                className="min-w-0 flex-1 text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <h3 className="text-sm font-semibold leading-snug tracking-tight text-[var(--text-primary)] line-clamp-2 group-hover/card:text-[var(--accent-ink)] transition-colors duration-150 ease-craft">
                  {assignment.assignmentTitle}
                </h3>
              </button>

              <div className="flex items-center gap-0.5 shrink-0 -mr-1 -mt-0.5">
                {totalCount > 0 && (
                  <button
                    type="button"
                    onClick={toggleExpanded}
                    aria-expanded={isExpanded}
                    aria-controls={`ac-body-${uid}`}
                    aria-label={
                      isExpanded
                        ? `Collapse tasks for ${assignment.assignmentTitle}`
                        : `Expand tasks for ${assignment.assignmentTitle}`
                    }
                    title={isExpanded ? 'Collapse subtasks' : 'Preview subtasks'}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <ChevronDown
                      aria-hidden="true"
                      className={`w-4 h-4 transition-transform duration-200 ease-craft motion-reduce:transition-none ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                      strokeWidth={1.5}
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onDelete(assignment.id)}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] opacity-65 hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--negative)] hover:bg-[var(--negative-tint)] transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  aria-label={`Delete ${assignment.assignmentTitle}`}
                  title="Delete assignment"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Urgency Badge + Source Metadata */}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium tabular ${
                  isAllDone
                    ? 'border-[var(--positive-border)] bg-[var(--positive-tint)] text-[var(--positive)]'
                    : BADGE_CLASSES[badge.tone]
                }`}
              >
                <UrgencyIcon className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{isAllDone ? 'Completed' : badge.label}</span>
              </span>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-raised)] text-xs text-[var(--text-secondary)] max-w-full truncate">
                <SourceIcon
                  className="w-3 h-3 text-[var(--text-muted)] shrink-0"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {assignment.courseOrSubject ?? fallbackSourceLabel}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Expandable Subtask Checklist Preview (CSS grid accordion) */}
        <div
          id={`ac-body-${uid}`}
          aria-hidden={!isExpanded}
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-craft motion-reduce:transition-none ${
            isExpanded
              ? 'grid-rows-[1fr] opacity-100'
              : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <div className="mx-3.5 h-px bg-[var(--border-hairline)]" />

            {totalCount === 0 ? (
              <p className="px-3.5 py-4 text-center text-xs text-[var(--text-muted)]">
                No subtasks yet.
              </p>
            ) : (
              <ul
                className="flex flex-col gap-0.5 p-2"
                role="list"
                onMouseLeave={() => setHoveredSubtaskId(null)}
              >
                {assignment.subtasks.map((subtask, idx) => {
                  const staggerStep = Math.min(idx, MAX_STAGGER_INDEX);
                  const bufferedMins = applyBufferMinutes(
                    subtask.estimatedMinutes,
                    bufferMultiplier,
                  );

                  return (
                    <li
                      key={subtask.id}
                      style={{
                        transitionDelay: isExpanded
                          ? `${staggerStep * 35}ms`
                          : '0ms',
                      }}
                      onMouseEnter={() => setHoveredSubtaskId(subtask.id)}
                      className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-[opacity,transform,background-color] ease-craft motion-reduce:transition-none ${
                        isExpanded
                          ? 'translate-y-0 opacity-100 duration-200'
                          : 'translate-y-1 opacity-0 duration-150'
                      } ${
                        hoveredSubtaskId === subtask.id
                          ? 'bg-[var(--bg-raised)]'
                          : 'bg-transparent'
                      }`}
                    >
                      <AnimatedCheckbox
                        size="sm"
                        tabIndex={isExpanded ? 0 : -1}
                        checked={subtask.completed}
                        ariaLabel={`Mark "${subtask.title}" as ${
                          subtask.completed ? 'incomplete' : 'complete'
                        }`}
                        onToggle={() => {
                          if (onToggleSubtask) {
                            onToggleSubtask(assignment.id, subtask.id);
                          } else {
                            onSelect(assignment.id);
                          }
                        }}
                      />

                      <button
                        type="button"
                        tabIndex={isExpanded ? 0 : -1}
                        onClick={() => onSelect(assignment.id)}
                        onFocus={() => setHoveredSubtaskId(subtask.id)}
                        onBlur={() => setHoveredSubtaskId(null)}
                        className="min-w-0 flex-1 flex items-center text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        <AnimatedStrikeText
                          text={subtask.title}
                          completed={subtask.completed}
                          className="inline-block max-w-full truncate text-xs leading-snug"
                        />
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!subtask.completed &&
                          subtask.priority === 'extra-high' && (
                            <span
                              className="priority-rainbow px-1.5 py-px rounded text-xs font-medium leading-tight"
                              title="Extra high priority"
                            >
                              !
                            </span>
                          )}
                        {!subtask.completed && subtask.priority === 'high' && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[var(--negative)]"
                            title="High priority"
                            aria-label="High priority"
                          />
                        )}
                        <span className="text-xs font-mono tabular text-[var(--text-muted)]">
                          {formatMinutes(bufferedMins)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Recessed Contextual Footer Tray */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs leading-none">
        <div className="min-w-0 flex-1 overflow-hidden" aria-live="polite">
          {hoveredSubtask ? (
            <div className="flex items-center gap-1.5 truncate text-[var(--text-secondary)] tabular">
              <span className="font-medium text-[var(--text-primary)]">
                {PRIORITY_LABELS[hoveredSubtask.priority]}
              </span>
              <span aria-hidden="true" className="text-[var(--text-muted)]">
                ·
              </span>
              <span className="font-mono text-[var(--text-muted)]">
                {formatMinutes(
                  applyBufferMinutes(
                    hoveredSubtask.estimatedMinutes,
                    bufferMultiplier,
                  ),
                )}
              </span>
              {hoveredSubtask.completed && (
                <>
                  <span aria-hidden="true" className="text-[var(--text-muted)]">
                    ·
                  </span>
                  <span className="text-[var(--positive)]">Done</span>
                </>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 truncate text-[var(--text-muted)] tabular">
              <span className="font-mono">
                {isAllDone
                  ? `${totalCount}/${totalCount} done`
                  : `${remainingCount} left`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock className="w-3 h-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                {remainingMinutes > 0
                  ? `${formatMinutes(remainingMinutes)}`
                  : 'All done'}
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(assignment.id)}
          className="group/open inline-flex shrink-0 items-center gap-1 rounded px-1 py-0.5 text-xs font-medium text-[var(--text-primary)] hover:text-[var(--accent-ink)] transition-colors duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <span>Open</span>
          <ArrowRight
            aria-hidden="true"
            className="w-3.5 h-3.5 transition-transform duration-150 ease-craft group-hover/open:translate-x-0.5 motion-reduce:transition-none"
            strokeWidth={1.75}
          />
        </button>
      </div>
    </div>
  );
};
