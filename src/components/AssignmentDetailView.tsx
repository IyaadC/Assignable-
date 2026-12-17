import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CalendarPlus,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Cpu,
  GripVertical,
  ListChecks,
  ListTodo,
  Loader2,
  Play,
  Plus,
  Split,
  Timer,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  ActiveTimerState,
  Assignment,
  BufferMultiplier,
  Priority,
  Subtask,
  TimerMode,
} from '../types';
import { formatMinutes, getDeadlineBadge } from '../utils/dateUtils';
import { assignmentToIcs, assignmentToMarkdown } from '../utils/exporters';
import {
  completeAndAdvanceFocus,
  previousFocusSubtask,
  resolveFocusSubtask,
  skipCurrentFocusSubtask,
} from '../utils/focusUtils';
import { applyBufferMinutes } from '../utils/storage';
import {
  formatRuleIndex,
  groupSubtasksForDisplay,
} from '../utils/subtaskGrouping';
import {
  computeTimerSnapshot,
  formatActualTimeSpent,
  formatTimerClock,
} from '../utils/timerUtils';
import { DeadlinePickerPopover } from './DeadlinePickerPopover';
import { FocusSpotlightView } from './FocusSpotlightView';
import { MicroStepsPanel } from './MicroStepsPanel';
import { SubtaskTimerWidget } from './SubtaskTimerWidget';
import {
  AnimatedCheckbox,
  AnimatedStrikeText,
  ChecklistCounterPill,
} from './ui/ChecklistPrimitives';
import { DurationRuler } from './ui/DurationRuler';
import { SegmentedTabs } from './ui/SegmentedTabs';

interface AssignmentDetailViewProps {
  assignment: Assignment;
  bufferMultiplier: BufferMultiplier;
  defaultFocusMode: boolean;
  breakingSubtaskId: string | null;
  generatingMicroForId: string | null;
  microStepErrorById: Record<string, string | null>;
  activeTimer: ActiveTimerState | null;
  nowMs: number;
  onBack: () => void;
  onUpdate: (updated: Assignment) => void;
  onBreakdownSubtask: (subtaskId: string) => Promise<void>;
  onGenerateMicroSteps: (subtaskId: string) => Promise<void>;
  onFallbackMicroSteps: (subtaskId: string) => void;
  onToggleMicroStep: (subtaskId: string, microId: string) => void;
  onAddMicroStep: (subtaskId: string, title: string, minutes: number) => void;
  onDeleteMicroStep: (subtaskId: string, microId: string) => void;
  onStartTimer: (
    subtask: Subtask,
    mode?: TimerMode,
    warmUp?: boolean,
    extraMinutes?: number,
  ) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onAddFiveMin: () => void;
  onSetTimerMinutes: (minutes: number) => void;
  onSwitchTimerMode: (mode: TimerMode) => void;
  onDismissTimer: () => void;
  onFocusModeChange?: (enabled: boolean) => void;
}

const PRIORITY_OPTIONS: Array<{
  value: Priority;
  label: string;
  badgeClass: string;
  swatchClass: string;
}> = [
  {
    value: 'low',
    label: 'Low',
    badgeClass:
      'border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)]',
    swatchClass: 'bg-[var(--text-muted)]',
  },
  {
    value: 'medium',
    label: 'Medium',
    badgeClass:
      'border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning)]',
    swatchClass: 'bg-[var(--warning)]',
  },
  {
    value: 'high',
    label: 'High',
    badgeClass:
      'border-[var(--negative-border)] bg-[var(--negative-tint)] text-[var(--negative)]',
    swatchClass: 'bg-[var(--negative)]',
  },
  {
    value: 'extra-high',
    label: 'Extra high',
    badgeClass: 'priority-rainbow font-medium',
    swatchClass:
      'bg-gradient-to-r from-red-500 via-emerald-500 to-purple-500',
  },
];

const PRIORITY_STYLES: Record<Priority, string> = {
  'extra-high': 'priority-rainbow font-medium',
  high: 'border-[var(--negative-border)] bg-[var(--negative-tint)] text-[var(--negative)]',
  medium: 'border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning)]',
  low: 'border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)]',
};

const PRIORITY_LABELS: Record<Priority, string> = {
  'extra-high': 'Extra high',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const AssignmentDetailView: React.FC<AssignmentDetailViewProps> = ({
  assignment,
  bufferMultiplier,
  defaultFocusMode,
  breakingSubtaskId,
  generatingMicroForId,
  microStepErrorById,
  activeTimer,
  nowMs,
  onBack,
  onUpdate,
  onBreakdownSubtask,
  onGenerateMicroSteps,
  onFallbackMicroSteps,
  onToggleMicroStep,
  onAddMicroStep,
  onDeleteMicroStep,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onAddFiveMin,
  onSetTimerMinutes,
  onSwitchTimerMode,
  onDismissTimer,
  onFocusModeChange,
}) => {
  const [focusMode, setFocusMode] = useState(defaultFocusMode);
  const [focusSubtaskId, setFocusSubtaskId] = useState<string | null>(null);
  const [skippedFocusIds, setSkippedFocusIds] = useState<string[]>([]);
  const [editingMinutesId, setEditingMinutesId] = useState<string | null>(null);
  const [minutesDraft, setMinutesDraft] = useState<string>('');
  const [openPriorityId, setOpenPriorityId] = useState<string | null>(null);
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newMinutes, setNewMinutes] = useState('30');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  useEffect(() => {
    setFocusMode(defaultFocusMode);
  }, [assignment.id, defaultFocusMode]);

  useEffect(() => {
    setFocusSubtaskId(null);
    setSkippedFocusIds([]);
    setOpenPriorityId(null);
  }, [assignment.id]);

  useEffect(() => {
    if (!openPriorityId) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-priority-picker="true"]')) return;
      setOpenPriorityId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenPriorityId(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openPriorityId]);

  const updateFocusMode = (next: boolean) => {
    setFocusMode(next);
    onFocusModeChange?.(next);
  };

  const badge = getDeadlineBadge(assignment.deadline.isoDate);

  const totalBufferedMinutes = assignment.subtasks.reduce(
    (sum, s) => sum + applyBufferMinutes(s.estimatedMinutes, bufferMultiplier),
    0,
  );
  const completedBufferedMinutes = assignment.subtasks
    .filter((s) => s.completed)
    .reduce(
      (sum, s) => sum + applyBufferMinutes(s.estimatedMinutes, bufferMultiplier),
      0,
    );
  const remainingBufferedMinutes = Math.max(
    0,
    totalBufferedMinutes - completedBufferedMinutes,
  );
  const completedCount = assignment.subtasks.filter((s) => s.completed).length;
  const progressPct =
    assignment.subtasks.length > 0
      ? Math.round((completedCount / assignment.subtasks.length) * 100)
      : 0;

  const commitUpdate = (partial: Partial<Assignment>) => {
    const nextSubtasks = partial.subtasks ?? assignment.subtasks;
    const rawTotal = nextSubtasks.reduce((sum, s) => sum + s.estimatedMinutes, 0);
    onUpdate({
      ...assignment,
      ...partial,
      totalEstimatedMinutes: rawTotal,
      updatedAt: new Date().toISOString(),
    });
  };

  const toggleSubtask = (id: string) => {
    commitUpdate({
      subtasks: assignment.subtasks.map((s) =>
        s.id === id ? { ...s, completed: !s.completed } : s,
      ),
    });
  };

  const updateSubtaskPriority = (id: string, priority: Priority) => {
    commitUpdate({
      subtasks: assignment.subtasks.map((s) =>
        s.id === id ? { ...s, priority } : s,
      ),
    });
    setOpenPriorityId(null);
  };

  const deleteSubtask = (id: string) => {
    commitUpdate({
      subtasks: assignment.subtasks.filter((s) => s.id !== id),
    });
  };

  const moveSubtask = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= assignment.subtasks.length || fromIdx === toIdx) return;
    const next = [...assignment.subtasks];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    commitUpdate({ subtasks: next });
  };

  const startEditMinutes = (task: Subtask) => {
    setEditingMinutesId(task.id);
    setMinutesDraft(String(task.estimatedMinutes));
  };

  const saveEditMinutes = (id: string) => {
    const parsed = Number(minutesDraft);
    if (Number.isFinite(parsed) && parsed > 0) {
      commitUpdate({
        subtasks: assignment.subtasks.map((s) =>
          s.id === id ? { ...s, estimatedMinutes: Math.round(parsed) } : s,
        ),
      });
    }
    setEditingMinutesId(null);
  };

  const updateTaskMinutesFromBuffered = (
    subtaskId: string,
    targetBufferedMinutes: number,
  ) => {
    const safeTarget = Math.max(1, Math.min(600, Math.round(targetBufferedMinutes)));
    const safeMult = bufferMultiplier > 0 ? bufferMultiplier : 1;
    const baseMinutes = Math.max(1, Math.round(safeTarget / safeMult));
    commitUpdate({
      subtasks: assignment.subtasks.map((s) =>
        s.id === subtaskId ? { ...s, estimatedMinutes: baseMinutes } : s,
      ),
    });
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const mins = Math.max(5, Math.round(Number(newMinutes) || 25));

    const item: Subtask = {
      id:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `custom-${Date.now()}`,
      title: trimmed,
      description: newDesc.trim(),
      estimatedMinutes: mins,
      priority: newPriority,
      completed: false,
    };

    commitUpdate({ subtasks: [...assignment.subtasks, item] });
    setNewTitle('');
    setNewDesc('');
    setNewMinutes('30');
    setNewPriority('medium');
    setAddingSubtask(false);
  };

  const handleCopyMarkdown = async () => {
    const md = assignmentToMarkdown(assignment, bufferMultiplier);
    await navigator.clipboard.writeText(md);
    setCopiedMarkdown(true);
    setTimeout(() => setCopiedMarkdown(false), 2000);
  };

  const handleDownloadIcs = () => {
    const ics = assignmentToIcs(assignment, bufferMultiplier);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = assignment.assignmentTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug || 'assignment'}-assignable.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const focusSelection = resolveFocusSubtask(
    assignment.subtasks,
    focusSubtaskId,
    skippedFocusIds,
  );

  const handleFocusDoneAndNext = (subtaskId: string) => {
    const res = completeAndAdvanceFocus(
      assignment.subtasks,
      subtaskId,
      skippedFocusIds,
    );
    commitUpdate({ subtasks: res.subtasks });
    setFocusSubtaskId(res.nextSubtask?.id ?? null);
    setSkippedFocusIds(res.skippedIds);
  };

  const handleFocusSkip = (subtaskId: string) => {
    const res = skipCurrentFocusSubtask(
      assignment.subtasks,
      subtaskId,
      skippedFocusIds,
    );
    setFocusSubtaskId(res.activeSubtask?.id ?? null);
    setSkippedFocusIds(res.skippedIds);
  };

  const handleFocusPrevious = (subtaskId: string) => {
    const res = previousFocusSubtask(
      assignment.subtasks,
      subtaskId,
      skippedFocusIds,
    );
    setFocusSubtaskId(res.activeSubtask?.id ?? null);
    setSkippedFocusIds(res.skippedIds);
  };

  const activeTimerSubtask =
    activeTimer && activeTimer.assignmentId === assignment.id
      ? assignment.subtasks.find((s) => s.id === activeTimer.subtaskId) ?? null
      : null;

  return (
    <div className="space-y-4 pb-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 h-8 px-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 ease-craft"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
          All assignments
        </button>

        <div className="flex items-center gap-1.5">
          {/* Focus Mode Toggle */}
          <SegmentedTabs<'list' | 'focus'>
            value={focusMode ? 'focus' : 'list'}
            onValueChange={(next) => updateFocusMode(next === 'focus')}
            size="sm"
            surface="surface"
            ariaLabel="Assignment view mode"
            options={[
              {
                value: 'list',
                label: 'List',
                icon: ListTodo,
                activeTone: 'surface',
              },
              {
                value: 'focus',
                label: 'Focus',
                icon: Zap,
                activeTone: 'accent',
              },
            ]}
          />

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="surface-card inline-flex items-center gap-1 h-8 px-2.5 rounded-lg hover:bg-[var(--bg-raised)] text-xs font-medium text-[var(--text-primary)] active:scale-[0.98] transition-colors duration-150 ease-craft"
            title="Copy checklist as Markdown for Notion or Obsidian"
          >
            {copiedMarkdown ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)]" strokeWidth={1.5} />
                MD
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadIcs}
            className="btn-primary inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
            title="Download .ics calendar file with deadline and study blocks"
          >
            <CalendarPlus className="w-3.5 h-3.5" strokeWidth={1.5} />
            .ics
          </button>
        </div>
      </div>

      {focusMode ? (
        <FocusSpotlightView
          assignment={assignment}
          activeSubtask={focusSelection.activeSubtask}
          remainingCount={focusSelection.remainingCount}
          bufferMultiplier={bufferMultiplier}
          activeTimer={activeTimer}
          nowMs={nowMs}
          generatingMicroForId={generatingMicroForId}
          microStepErrorById={microStepErrorById}
          onDoneAndNext={handleFocusDoneAndNext}
          onPrevious={handleFocusPrevious}
          onSkip={handleFocusSkip}
          onShowFullChecklist={() => updateFocusMode(false)}
          onStartWarmUp={(subtask) => onStartTimer(subtask, 'countdown', true)}
          onStartTimer={onStartTimer}
          onPauseTimer={onPauseTimer}
          onResumeTimer={onResumeTimer}
          onResetTimer={onResetTimer}
          onAddFiveMin={onAddFiveMin}
          onSetTimerMinutes={onSetTimerMinutes}
          onUpdateTaskMinutes={updateTaskMinutesFromBuffered}
          onSwitchTimerMode={onSwitchTimerMode}
          onGenerateMicroSteps={(id) => void onGenerateMicroSteps(id)}
          onFallbackMicroSteps={onFallbackMicroSteps}
          onToggleMicroStep={onToggleMicroStep}
          onAddMicroStep={onAddMicroStep}
          onDeleteMicroStep={onDeleteMicroStep}
        />
      ) : (
        <>
          {/* Editable Title, Course & Deadline */}
          <div className="surface-card rounded-xl p-4 space-y-3">
            <div className="space-y-1.5">
              <input
                type="text"
                value={assignment.courseOrSubject ?? ''}
                onChange={(e) =>
                  commitUpdate({
                    courseOrSubject: e.target.value.trim() ? e.target.value : null,
                  })
                }
                placeholder="Course or subject"
                aria-label="Course or subject"
                className="w-full bg-transparent text-xs font-medium text-[var(--accent-ink)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />

              <input
                type="text"
                value={assignment.assignmentTitle}
                onChange={(e) =>
                  commitUpdate({
                    assignmentTitle: e.target.value || 'Untitled assignment',
                  })
                }
                aria-label="Assignment title"
                className="w-full bg-transparent text-base font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] rounded-md px-1 -mx-1"
              />
            </div>

            {/* Deadline Picker */}
            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <Calendar className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                  Deadline
                </span>
                <span className="text-xs font-mono tabular text-[var(--accent-ink)]">
                  {badge.label}
                </span>
              </div>

              <DeadlinePickerPopover
                isoDate={assignment.deadline.isoDate}
                onChange={(iso) => {
                  commitUpdate({
                    deadline: {
                      ...assignment.deadline,
                      isoDate: iso,
                      confidence: iso ? 'high' : 'low',
                    },
                  });
                }}
              />

              {!assignment.deadline.isoDate && (
                <div className="flex items-start gap-2 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-tint)] px-3 py-2 text-xs text-[var(--warning)]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span className="leading-snug">
                    No deadline was detected. Choose a due date above to enable countdowns and calendar blocks.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Moment 1: Assignment Time Ledger & Progress */}
          <div className="surface-card rounded-xl p-4 space-y-3">
            {assignment.summary && (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {assignment.summary}
              </p>
            )}

            {/* Inline Time Ledger */}
            <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] py-2.5">
              <div className="px-3">
                <div className="text-xs text-[var(--text-muted)]">Remaining</div>
                <div className="text-sm font-mono tabular font-medium text-[var(--accent-ink)] mt-0.5">
                  {formatMinutes(remainingBufferedMinutes)}
                </div>
              </div>
              <div className="px-3">
                <div className="text-xs text-[var(--text-muted)]">Completed</div>
                <div className="text-sm font-mono tabular font-medium text-[var(--text-primary)] mt-0.5">
                  {formatMinutes(completedBufferedMinutes)}
                </div>
              </div>
              <div className="px-3">
                <div className="text-xs text-[var(--text-muted)]">
                  Total {bufferMultiplier !== 1 ? `(${bufferMultiplier}x)` : ''}
                </div>
                <div className="text-sm font-mono tabular font-medium text-[var(--text-secondary)] mt-0.5">
                  {formatMinutes(totalBufferedMinutes)}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono tabular text-[var(--text-muted)]">
                <span>
                  {completedCount} of {assignment.subtasks.length} steps complete
                </span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width,background-color] duration-300 ease-craft"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: progressPct === 100 ? 'var(--positive)' : 'var(--accent)',
                  }}
                />
              </div>
            </div>

            {assignment.modelUsed && (
              <div className="flex items-center gap-1.5 text-xs font-mono text-[var(--text-muted)] pt-0.5">
                <Cpu className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{assignment.modelUsed}</span>
              </div>
            )}
          </div>

          {/* Pinned Subtask Timer (when active for this assignment) */}
          {activeTimerSubtask && (
            <SubtaskTimerWidget
              compact
              subtask={activeTimerSubtask}
              activeTimer={activeTimer}
              nowMs={nowMs}
              bufferedMinutes={applyBufferMinutes(
                activeTimerSubtask.estimatedMinutes,
                bufferMultiplier,
              )}
              onStart={(mode, warmUp, extraMin) =>
                onStartTimer(activeTimerSubtask, mode, warmUp, extraMin)
              }
              onPause={onPauseTimer}
              onResume={onResumeTimer}
              onReset={onResetTimer}
              onAddFiveMin={onAddFiveMin}
              onSetCountdownMinutes={onSetTimerMinutes}
              onUpdateTaskMinutes={(mins) =>
                updateTaskMinutesFromBuffered(activeTimerSubtask.id, mins)
              }
              onSwitchMode={onSwitchTimerMode}
              onDismiss={onDismissTimer}
            />
          )}

          {/* Interactive Subtask Checklist */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-medium text-[var(--text-secondary)]">
                  Subtasks
                </h3>
                <ChecklistCounterPill
                  completed={completedCount}
                  total={assignment.subtasks.length}
                />
              </div>
              <button
                type="button"
                onClick={() => setAddingSubtask((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-ink)] hover:underline"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                Add subtask
              </button>
            </div>

            {addingSubtask && (
              <form
                onSubmit={handleAddSubtask}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5 shadow-soft"
              >
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Actionable step title"
                  autoFocus
                  required
                  className="w-full h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Optional hint or deliverable note"
                  className="w-full h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
                <DurationRuler
                  compact
                  min={5}
                  max={240}
                  value={Math.max(5, Math.min(240, Math.round(Number(newMinutes) || 30)))}
                  onChange={(mins) => setNewMinutes(String(mins))}
                  label="Estimated subtask minutes"
                />
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={5}
                      max={480}
                      value={newMinutes}
                      onChange={(e) => setNewMinutes(e.target.value)}
                      className="w-16 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-2 text-xs font-mono tabular text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                    <span className="text-xs text-[var(--text-muted)]">min</span>
                  </div>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as Priority)}
                    className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  >
                    <option value="extra-high">Extra high</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                  <div className="flex-1" />
                  <button
                    type="button"
                    onClick={() => setAddingSubtask(false)}
                    className="h-8 px-2.5 rounded-lg text-xs text-[var(--text-muted)] hover:bg-[var(--bg-raised)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary h-8 px-3 rounded-lg text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {groupSubtasksForDisplay(assignment.subtasks).map((group) => {
                const isTintedTone = group.tone === 1;

                const renderTaskRow = (
                  task: Subtask,
                  flatIndex: number,
                  stepLabel: string,
                  grouped: boolean,
                ) => {
                  const bufferedMins = applyBufferMinutes(
                    task.estimatedMinutes,
                    bufferMultiplier,
                  );
                  const isBreaking = breakingSubtaskId === task.id;
                  const ruleIdx = formatRuleIndex(stepLabel);

                  const rowSurface = grouped
                    ? 'border-[var(--border-hairline)] bg-[var(--bg-page)]'
                    : isTintedTone
                      ? 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] shadow-soft'
                      : 'surface-card';

                  return (
                    <div
                      key={task.id}
                      draggable={editingMinutesId !== task.id}
                      onDragStart={() => {
                        if (editingMinutesId === task.id) return;
                        setDragIndex(flatIndex);
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null) {
                          moveSubtask(dragIndex, flatIndex);
                          setDragIndex(null);
                        }
                      }}
                      onDragEnd={() => setDragIndex(null)}
                      className={`rounded-xl border p-3 transition-colors duration-150 ease-craft ${rowSurface} ${
                        task.completed ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {/* Signature Ruled Index */}
                        <span className="w-8 pt-0.5 text-xs font-mono tabular text-[var(--text-muted)] shrink-0">
                          {ruleIdx}
                        </span>

                        <AnimatedCheckbox
                          checked={task.completed}
                          onToggle={() => toggleSubtask(task.id)}
                          ariaLabel={
                            task.completed
                              ? `Mark "${task.title}" incomplete`
                              : `Mark "${task.title}" complete`
                          }
                          className="mt-0.5"
                        />

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flow-root">
                            {/* Right-floated Priority (top) + Estimate (below) stack */}
                            <div
                              data-priority-picker="true"
                              className="float-right ml-2.5 mb-1 relative flex flex-col items-end gap-1"
                            >
                              <button
                                type="button"
                                aria-haspopup="listbox"
                                aria-expanded={openPriorityId === task.id}
                                onClick={() =>
                                  setOpenPriorityId((prev) =>
                                    prev === task.id ? null : task.id,
                                  )
                                }
                                title="Click to change task priority"
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs whitespace-nowrap hover:brightness-95 dark:hover:brightness-110 transition-[filter,transform] duration-150 ease-craft active:scale-[0.97] ${
                                  PRIORITY_STYLES[task.priority]
                                }`}
                              >
                                {task.priority === 'extra-high' && (
                                  <span
                                    aria-hidden="true"
                                    className="w-1.5 h-1.5 rounded-full bg-gradient-to-r from-red-500 via-emerald-500 to-purple-500 shrink-0"
                                  />
                                )}
                                <span>{PRIORITY_LABELS[task.priority]}</span>
                                <ChevronDown className="w-3 h-3 opacity-65 shrink-0" strokeWidth={1.75} />
                              </button>

                              {openPriorityId === task.id && (
                                <div
                                  role="listbox"
                                  aria-label={`Select priority for ${task.title}`}
                                  className="absolute right-0 top-7 z-30 min-w-[138px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-card space-y-0.5"
                                >
                                  {PRIORITY_OPTIONS.map((opt) => {
                                    const selected = task.priority === opt.value;
                                    return (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        role="option"
                                        aria-selected={selected}
                                        onClick={() =>
                                          updateSubtaskPriority(task.id, opt.value)
                                        }
                                        className={`w-full flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors duration-150 ease-craft ${
                                          selected
                                            ? 'bg-[var(--bg-raised)] font-medium text-[var(--text-primary)]'
                                            : 'hover:bg-[var(--bg-page)] text-[var(--text-secondary)]'
                                        }`}
                                      >
                                        <span
                                          className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded border text-xs ${opt.badgeClass}`}
                                        >
                                          <span
                                            aria-hidden="true"
                                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.swatchClass}`}
                                          />
                                          {opt.label}
                                        </span>
                                        {selected && (
                                          <Check
                                            className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0"
                                            strokeWidth={2}
                                          />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  editingMinutesId === task.id
                                    ? saveEditMinutes(task.id)
                                    : startEditMinutes(task)
                                }
                                title="Click to edit base minutes"
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-mono tabular whitespace-nowrap transition-colors duration-150 ease-craft ${
                                  editingMinutesId === task.id
                                    ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--accent-ink)]'
                                    : 'bg-[var(--bg-raised)] hover:border-[var(--border-strong)] border-transparent text-[var(--text-secondary)]'
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                                {formatMinutes(bufferedMins)}
                              </button>
                            </div>

                            <div className="text-xs font-medium leading-snug break-words">
                              <AnimatedStrikeText
                                text={task.title}
                                completed={task.completed}
                              />
                            </div>

                            {task.description && (
                              <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed break-words">
                                {task.description}
                              </p>
                            )}
                          </div>

                          {editingMinutesId === task.id && (
                            <div className="rounded-lg border border-[var(--accent-border)] bg-[var(--bg-page)] p-2.5 space-y-2">
                              <DurationRuler
                                compact
                                min={1}
                                max={240}
                                value={Math.max(
                                  1,
                                  Math.min(240, Math.round(Number(minutesDraft) || task.estimatedMinutes)),
                                )}
                                onChange={(mins) => setMinutesDraft(String(mins))}
                                label={`Base minutes for ${task.title}`}
                              />
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min={1}
                                    max={600}
                                    value={minutesDraft}
                                    onChange={(e) => setMinutesDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') saveEditMinutes(task.id);
                                      if (e.key === 'Escape') setEditingMinutesId(null);
                                    }}
                                    autoFocus
                                    className="w-16 h-7 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs font-mono tabular text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                                  />
                                  <span className="text-xs text-[var(--text-muted)]">
                                    base min
                                  </span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingMinutesId(null)}
                                    className="h-7 px-2 rounded text-xs text-[var(--text-muted)] hover:bg-[var(--bg-raised)]"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => saveEditMinutes(task.id)}
                                    className="btn-primary h-7 px-2.5 rounded text-xs font-medium"
                                  >
                                    Apply
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Action row */}
                          <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {(task.actualSeconds ?? 0) >= 10 && (
                                <span className="px-2 py-0.5 rounded-md bg-[var(--bg-raised)] text-xs font-mono tabular text-[var(--text-muted)]">
                                  Spent {formatActualTimeSpent(task.actualSeconds)}
                                </span>
                              )}

                              {!task.completed && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (activeTimer?.subtaskId === task.id) {
                                        if (activeTimer.status === 'running') {
                                          onPauseTimer();
                                        } else {
                                          onResumeTimer();
                                        }
                                      } else {
                                        onStartTimer(task, 'countdown', false);
                                      }
                                    }}
                                    className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium transition-colors duration-150 ease-craft ${
                                      activeTimer?.subtaskId === task.id &&
                                      activeTimer.status === 'running'
                                        ? 'border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning)]'
                                        : 'bg-[var(--bg-raised)] text-[var(--text-primary)] hover:border-[var(--border-strong)] border border-transparent'
                                    }`}
                                    title="Start or pause timer on this subtask"
                                  >
                                    {activeTimer?.subtaskId === task.id ? (
                                      <>
                                        <Timer className="w-3.5 h-3.5" strokeWidth={1.5} />
                                        <span className="font-mono tabular">
                                          {formatTimerClock(
                                            activeTimer.mode === 'countdown'
                                              ? computeTimerSnapshot(activeTimer, nowMs)
                                                  .remainingSeconds
                                              : computeTimerSnapshot(activeTimer, nowMs)
                                                  .totalElapsedSeconds,
                                          )}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <Play className="w-3.5 h-3.5" strokeWidth={1.5} />
                                        Timer
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={generatingMicroForId === task.id}
                                    onClick={() => void onGenerateMicroSteps(task.id)}
                                    className="inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium text-[var(--text-primary)] bg-[var(--bg-raised)] hover:border-[var(--border-strong)] border border-transparent disabled:opacity-50 transition-colors duration-150 ease-craft"
                                    title="Break this subtask into 5-15m micro-steps"
                                  >
                                    <ListChecks className="w-3.5 h-3.5" strokeWidth={1.5} />
                                    {generatingMicroForId === task.id
                                      ? 'Working'
                                      : 'Micro-steps'}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBreaking}
                                    onClick={() => void onBreakdownSubtask(task.id)}
                                    className="inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-tint)] border border-[var(--accent-border)] hover:opacity-85 disabled:opacity-50 transition-[transform,opacity] duration-150 ease-craft"
                                    title="Split this step into smaller subtasks"
                                  >
                                    {isBreaking ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
                                    ) : (
                                      <Split className="w-3.5 h-3.5" strokeWidth={1.5} />
                                    )}
                                    {isBreaking ? 'Splitting' : 'Break down further'}
                                  </button>
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-0.5 opacity-60 hover:opacity-100 focus-within:opacity-100 shrink-0 transition-opacity duration-150 ease-craft">
                              <span
                                className="p-1 text-[var(--text-muted)] cursor-grab"
                                title="Drag to reorder"
                              >
                                <GripVertical className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </span>
                              <button
                                type="button"
                                disabled={flatIndex === 0}
                                onClick={() => moveSubtask(flatIndex, flatIndex - 1)}
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                                aria-label="Move subtask up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </button>
                              <button
                                type="button"
                                disabled={flatIndex === assignment.subtasks.length - 1}
                                onClick={() => moveSubtask(flatIndex, flatIndex + 1)}
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                                aria-label="Move subtask down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSubtask(task.id)}
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--negative)]"
                                aria-label="Delete subtask"
                              >
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </button>
                            </div>
                          </div>

                          <MicroStepsPanel
                            subtask={task}
                            isGenerating={generatingMicroForId === task.id}
                            aiError={microStepErrorById[task.id]}
                            onGenerateAI={() => void onGenerateMicroSteps(task.id)}
                            onUseFallbackTemplate={() => onFallbackMicroSteps(task.id)}
                            onToggleMicroStep={(microId) =>
                              onToggleMicroStep(task.id, microId)
                            }
                            onAddMicroStep={(title, mins) =>
                              onAddMicroStep(task.id, title, mins)
                            }
                            onDeleteMicroStep={(microId) =>
                              onDeleteMicroStep(task.id, microId)
                            }
                            onCompleteParent={() => toggleSubtask(task.id)}
                          />
                        </div>
                      </div>
                    </div>
                  );
                };

                if (group.isBrokenDown || group.items.length > 1) {
                  const groupDoneCount = group.items.filter(
                    (item) => item.subtask.completed,
                  ).length;
                  const groupMinutes = group.items.reduce(
                    (sum, item) =>
                      sum +
                      applyBufferMinutes(
                        item.subtask.estimatedMinutes,
                        bufferMultiplier,
                      ),
                    0,
                  );

                  return (
                    <div
                      key={group.key}
                      className={`rounded-xl border p-3 space-y-2.5 shadow-soft ${
                        isTintedTone
                          ? 'border-[var(--accent-border)] bg-[var(--bg-subtle)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 px-1">
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="shrink-0 font-mono tabular text-xs font-medium text-[var(--accent-ink)]">
                            {formatRuleIndex(`Task ${group.mainIndex}`)}
                          </span>
                          <h4 className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {group.groupTitle}
                          </h4>
                        </div>
                        <span className="shrink-0 text-xs font-mono tabular text-[var(--text-muted)]">
                          {groupDoneCount}/{group.items.length} · {formatMinutes(groupMinutes)}
                        </span>
                      </div>

                      <div className="border-l-2 border-[var(--accent-border)] pl-2.5 space-y-2">
                        {group.items.map((item) =>
                          renderTaskRow(
                            item.subtask,
                            item.flatIndex,
                            item.stepLabel,
                            true,
                          ),
                        )}
                      </div>
                    </div>
                  );
                }

                const single = group.items[0];
                return renderTaskRow(
                  single.subtask,
                  single.flatIndex,
                  single.stepLabel,
                  false,
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
