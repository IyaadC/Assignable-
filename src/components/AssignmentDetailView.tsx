import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  GripVertical,
  ListChecks,
  ListTodo,
  Play,
  Plus,
  Sparkles,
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
  resolveFocusSubtask,
  skipCurrentFocusSubtask,
} from '../utils/focusUtils';
import { applyBufferMinutes } from '../utils/storage';
import { groupSubtasksForDisplay } from '../utils/subtaskGrouping';
import {
  computeTimerSnapshot,
  formatActualTimeSpent,
  formatTimerClock,
} from '../utils/timerUtils';
import { DeadlinePickerPopover } from './DeadlinePickerPopover';
import { FocusSpotlightView } from './FocusSpotlightView';
import { MicroStepsPanel } from './MicroStepsPanel';
import { SubtaskTimerWidget } from './SubtaskTimerWidget';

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
  onStartTimer: (subtask: Subtask, mode?: TimerMode, warmUp?: boolean) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onAddFiveMin: () => void;
  onSwitchTimerMode: (mode: TimerMode) => void;
  onDismissTimer: () => void;
}

const PRIORITY_STYLES: Record<Priority, string> = {
  high: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/50',
  medium:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/50',
  low: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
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
  onSwitchTimerMode,
  onDismissTimer,
}) => {
  const [focusMode, setFocusMode] = useState(defaultFocusMode);
  const [focusSubtaskId, setFocusSubtaskId] = useState<string | null>(null);
  const [skippedFocusIds, setSkippedFocusIds] = useState<string[]>([]);
  const [editingMinutesId, setEditingMinutesId] = useState<string | null>(null);
  const [minutesDraft, setMinutesDraft] = useState<string>('');
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newMinutes, setNewMinutes] = useState('30');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  useEffect(() => {
    setFocusSubtaskId(null);
    setSkippedFocusIds([]);
  }, [assignment.id]);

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
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-brand-700 dark:hover:text-brand-400 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Assignments
        </button>

        <div className="flex items-center gap-1.5">
          {/* Focus Mode Toggle */}
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                !focusMode
                  ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
              }`}
            >
              <ListTodo className="w-3 h-3" />
              List
            </button>
            <button
              type="button"
              onClick={() => setFocusMode(true)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold transition-colors ${
                focusMode
                  ? 'bg-brand-400 text-slate-950'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
              }`}
            >
              <Zap className="w-3 h-3" />
              Focus
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-brand-500 dark:hover:border-brand-400 transition-colors"
            title="Copy checklist as Markdown for Notion or Obsidian"
          >
            {copiedMarkdown ? (
              <>
                <Check className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                MD
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadIcs}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-400 hover:bg-brand-500 text-[11px] font-bold text-slate-950 shadow-sm transition-colors"
            title="Download .ics calendar file with deadline and study blocks"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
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
          onSkip={handleFocusSkip}
          onShowFullChecklist={() => setFocusMode(false)}
          onStartWarmUp={(subtask) => onStartTimer(subtask, 'countdown', true)}
          onStartTimer={onStartTimer}
          onPauseTimer={onPauseTimer}
          onResumeTimer={onResumeTimer}
          onResetTimer={onResetTimer}
          onAddFiveMin={onAddFiveMin}
          onSwitchTimerMode={onSwitchTimerMode}
          onGenerateMicroSteps={(id) => void onGenerateMicroSteps(id)}
          onFallbackMicroSteps={onFallbackMicroSteps}
          onToggleMicroStep={onToggleMicroStep}
          onAddMicroStep={onAddMicroStep}
          onDeleteMicroStep={onDeleteMicroStep}
        />
      ) : (
        <>

      {/* Editable Title & Course */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-soft space-y-3">
        <div className="space-y-2">
          <input
            type="text"
            value={assignment.courseOrSubject ?? ''}
            onChange={(e) =>
              commitUpdate({
                courseOrSubject: e.target.value.trim() ? e.target.value : null,
              })
            }
            placeholder="Course or subject (optional)"
            aria-label="Course or subject"
            className="w-full bg-transparent text-[11px] font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400 placeholder:text-slate-400 focus:outline-none"
          />

          <input
            type="text"
            value={assignment.assignmentTitle}
            onChange={(e) =>
              commitUpdate({
                assignmentTitle: e.target.value || 'Untitled Assignment',
              })
            }
            aria-label="Assignment title"
            className="w-full bg-transparent text-base font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/40 rounded-md px-1 -mx-1"
          />
        </div>

        {/* Deadline Picker */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              Deadline
            </span>
            <span className="text-[11px] font-semibold text-brand-700 dark:text-brand-400">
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
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/40 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                No explicit deadline was detected. Pick a target due date above to enable countdown alerts and calendar study blocks.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Summary & Time Progress Banner */}
      <div className="rounded-xl border border-brand-500/35 dark:border-brand-400/25 bg-gradient-to-br from-brand-50/90 via-white to-emerald-50/60 dark:from-brand-900/30 dark:via-slate-900 dark:to-emerald-950/20 p-4 space-y-3">
        {assignment.summary && (
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {assignment.summary}
          </p>
        )}

        {assignment.modelUsed && (
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-brand-500/30 dark:border-brand-400/25 bg-white/80 dark:bg-slate-900/75 text-[10px] font-medium text-slate-600 dark:text-slate-300">
            <Sparkles className="w-2.5 h-2.5 text-brand-700 dark:text-brand-400" />
            <span>Model: {assignment.modelUsed}</span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="rounded-lg bg-white/85 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2">
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Remaining
            </div>
            <div className="text-sm font-bold text-brand-700 dark:text-brand-400">
              {formatMinutes(remainingBufferedMinutes)}
            </div>
          </div>
          <div className="rounded-lg bg-white/85 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2">
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Completed
            </div>
            <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
              {formatMinutes(completedBufferedMinutes)}
            </div>
          </div>
          <div className="rounded-lg bg-white/85 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2">
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Total {bufferMultiplier !== 1 ? `(${bufferMultiplier}x)` : ''}
            </div>
            <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {formatMinutes(totalBufferedMinutes)}
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-medium">
            <span>
              {completedCount} of {assignment.subtasks.length} steps complete
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-brand-500 dark:bg-brand-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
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
          onStart={(mode, warmUp) => onStartTimer(activeTimerSubtask, mode, warmUp)}
          onPause={onPauseTimer}
          onResume={onResumeTimer}
          onReset={onResetTimer}
          onAddFiveMin={onAddFiveMin}
          onSwitchMode={onSwitchTimerMode}
          onDismiss={onDismissTimer}
        />
      )}

      {/* Interactive Subtask Checklist */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Subtasks
          </h3>
          <button
            type="button"
            onClick={() => setAddingSubtask((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-400 hover:underline"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Subtask
          </button>
        </div>

        {addingSubtask && (
          <form
            onSubmit={handleAddSubtask}
            className="rounded-xl border border-brand-500/40 dark:border-brand-400/35 bg-white dark:bg-slate-900 p-3 space-y-2.5 shadow-soft"
          >
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Action-oriented step title..."
              autoFocus
              required
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Optional hint or deliverable note..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={newMinutes}
                  onChange={(e) => setNewMinutes(e.target.value)}
                  className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
                />
                <span className="text-[11px] text-slate-500">min</span>
              </div>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as Priority)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <div className="flex-1" />
              <button
                type="button"
                onClick={() => setAddingSubtask(false)}
                className="px-2.5 py-1 rounded-lg text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1 rounded-lg bg-brand-400 hover:bg-brand-500 text-xs font-bold text-slate-950"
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

              const rowToneClasses = grouped
                ? task.completed
                  ? isTintedTone
                    ? 'border-brand-500/15 dark:border-brand-400/15 bg-brand-50/40 dark:bg-emerald-950/20 opacity-75'
                    : 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/80 dark:bg-slate-900/50 opacity-75'
                  : isTintedTone
                    ? 'border-brand-500/25 dark:border-brand-400/20 bg-brand-100/55 dark:bg-emerald-950/40'
                    : 'border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/90'
                : task.completed
                  ? isTintedTone
                    ? 'border-brand-500/20 dark:border-brand-400/20 bg-brand-50/45 dark:bg-emerald-950/20 opacity-75'
                    : 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/80 dark:bg-slate-900/50 opacity-75'
                  : isTintedTone
                    ? 'border-brand-500/30 dark:border-brand-400/25 bg-brand-50/80 dark:bg-emerald-950/35 shadow-soft'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-soft';

              return (
                <div
                  key={task.id}
                  draggable
                  onDragStart={() => setDragIndex(flatIndex)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null) {
                      moveSubtask(dragIndex, flatIndex);
                      setDragIndex(null);
                    }
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`group rounded-xl border p-3 transition-all ${rowToneClasses}`}
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSubtask(task.id)}
                      aria-label={
                        task.completed
                          ? `Mark "${task.title}" incomplete`
                          : `Mark "${task.title}" complete`
                      }
                      className={`mt-0.5 w-[18px] h-[18px] rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        task.completed
                          ? 'bg-brand-400 border-brand-500 text-slate-950'
                          : 'border-slate-300 dark:border-slate-600 hover:border-brand-500 bg-white dark:bg-slate-950'
                      }`}
                    >
                      {task.completed && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      {/* Task / Step Heading */}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            isTintedTone
                              ? 'text-brand-800 dark:text-brand-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {stepLabel}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-xs font-semibold leading-snug ${
                            task.completed
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </span>

                        <div className="flex items-center gap-1 shrink-0">
                          {editingMinutesId === task.id ? (
                            <input
                              type="number"
                              min={1}
                              max={600}
                              value={minutesDraft}
                              onChange={(e) => setMinutesDraft(e.target.value)}
                              onBlur={() => saveEditMinutes(task.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveEditMinutes(task.id);
                                if (e.key === 'Escape') setEditingMinutesId(null);
                              }}
                              autoFocus
                              className="w-14 rounded border border-brand-500 bg-white dark:bg-slate-950 px-1.5 py-0.5 text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditMinutes(task)}
                              title="Click to edit base minutes"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-brand-100 dark:hover:bg-brand-900/40 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-colors"
                            >
                              <Clock className="w-2.5 h-2.5" />
                              {formatMinutes(bufferedMins)}
                            </button>
                          )}
                        </div>
                      </div>

                      {task.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          {task.description}
                        </p>
                      )}

                      {/* Action row */}
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-medium capitalize ${
                              PRIORITY_STYLES[task.priority]
                            }`}
                          >
                            {task.priority}
                          </span>

                          {(task.actualSeconds ?? 0) >= 10 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-500 dark:text-slate-400">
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
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                                  activeTimer?.subtaskId === task.id &&
                                  activeTimer.status === 'running'
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-brand-100 dark:hover:bg-brand-900/40'
                                }`}
                                title="Start or pause timer on this subtask"
                              >
                                {activeTimer?.subtaskId === task.id ? (
                                  <>
                                    <Timer className="w-2.5 h-2.5" />
                                    {formatTimerClock(
                                      activeTimer.mode === 'countdown'
                                        ? computeTimerSnapshot(activeTimer, nowMs)
                                            .remainingSeconds
                                        : computeTimerSnapshot(activeTimer, nowMs)
                                            .totalElapsedSeconds,
                                    )}
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-2.5 h-2.5" />
                                    Timer
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={generatingMicroForId === task.id}
                                onClick={() => void onGenerateMicroSteps(task.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-brand-100 dark:hover:bg-brand-900/40 disabled:opacity-50 transition-colors"
                                title="Break this subtask into tiny 5-15m micro-steps"
                              >
                                <ListChecks className="w-2.5 h-2.5" />
                                {generatingMicroForId === task.id
                                  ? 'Micro...'
                                  : 'Micro-steps'}
                              </button>

                              <button
                                type="button"
                                disabled={isBreaking}
                                onClick={() => void onBreakdownSubtask(task.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-brand-800 dark:text-brand-300 bg-brand-100/90 dark:bg-brand-900/45 hover:bg-brand-200 dark:hover:bg-brand-900/75 disabled:opacity-50 transition-colors"
                                title="Use AI to split this step into smaller tasks"
                              >
                                <Sparkles className={`w-2.5 h-2.5 ${isBreaking ? 'animate-spin' : ''}`} />
                                {isBreaking ? 'Splitting...' : 'Break down further'}
                              </button>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          <span
                            className="p-1 text-slate-300 dark:text-slate-600 cursor-grab"
                            title="Drag to reorder"
                          >
                            <GripVertical className="w-3 h-3" />
                          </span>
                          <button
                            type="button"
                            disabled={flatIndex === 0}
                            onClick={() => moveSubtask(flatIndex, flatIndex - 1)}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                            aria-label="Move subtask up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={flatIndex === assignment.subtasks.length - 1}
                            onClick={() => moveSubtask(flatIndex, flatIndex + 1)}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                            aria-label="Move subtask down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSubtask(task.id)}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                            aria-label="Delete subtask"
                          >
                            <Trash2 className="w-3 h-3" />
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
                  className={`rounded-2xl border p-2.5 space-y-2 shadow-soft ${
                    isTintedTone
                      ? 'border-brand-500/35 dark:border-brand-400/25 bg-brand-50/70 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                          isTintedTone
                            ? 'bg-brand-400 text-slate-950'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        Task {group.mainIndex}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {group.groupTitle}
                      </h4>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {groupDoneCount}/{group.items.length} · {formatMinutes(groupMinutes)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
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
