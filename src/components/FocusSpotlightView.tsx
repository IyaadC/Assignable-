import React from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  Flame,
  ListTodo,
  Loader2,
  SkipForward,
  Split,
  Zap,
} from 'lucide-react';
import type {
  ActiveTimerState,
  Assignment,
  BufferMultiplier,
  Subtask,
  TimerMode,
} from '../types';
import { formatMinutes, getDeadlineBadge } from '../utils/dateUtils';
import { applyBufferMinutes } from '../utils/storage';
import {
  formatRuleIndex,
  groupSubtasksForDisplay,
} from '../utils/subtaskGrouping';
import { MicroStepsPanel } from './MicroStepsPanel';
import { SubtaskTimerWidget } from './SubtaskTimerWidget';

interface FocusSpotlightViewProps {
  assignment: Assignment;
  activeSubtask: Subtask | null;
  remainingCount: number;
  bufferMultiplier: BufferMultiplier;
  activeTimer: ActiveTimerState | null;
  nowMs: number;
  generatingMicroForId: string | null;
  microStepErrorById: Record<string, string | null>;
  onDoneAndNext: (subtaskId: string) => void;
  onPrevious: (subtaskId: string) => void;
  onSkip: (subtaskId: string) => void;
  onShowFullChecklist: () => void;
  onStartWarmUp: (subtask: Subtask) => void;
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
  onUpdateTaskMinutes?: (subtaskId: string, minutes: number) => void;
  onSwitchTimerMode: (mode: TimerMode) => void;
  onGenerateMicroSteps: (subtaskId: string) => void;
  onFallbackMicroSteps: (subtaskId: string) => void;
  onToggleMicroStep: (subtaskId: string, microId: string) => void;
  onAddMicroStep: (subtaskId: string, title: string, minutes: number) => void;
  onDeleteMicroStep: (subtaskId: string, microId: string) => void;
}

export const FocusSpotlightView: React.FC<FocusSpotlightViewProps> = ({
  assignment,
  activeSubtask,
  remainingCount,
  bufferMultiplier,
  activeTimer,
  nowMs,
  generatingMicroForId,
  microStepErrorById,
  onDoneAndNext,
  onPrevious,
  onSkip,
  onShowFullChecklist,
  onStartWarmUp,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onAddFiveMin,
  onSetTimerMinutes,
  onUpdateTaskMinutes,
  onSwitchTimerMode,
  onGenerateMicroSteps,
  onFallbackMicroSteps,
  onToggleMicroStep,
  onAddMicroStep,
  onDeleteMicroStep,
}) => {
  const totalCount = assignment.subtasks.length;
  const completedCount = assignment.subtasks.filter((s) => s.completed).length;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const deadlineBadge = getDeadlineBadge(assignment.deadline.isoDate);

  const displayGroups = groupSubtasksForDisplay(assignment.subtasks);
  const rawStepLabel = activeSubtask
    ? displayGroups
        .flatMap((g) => g.items)
        .find((i) => i.subtask.id === activeSubtask.id)?.stepLabel ?? 'Focus'
    : '';
  const ruleIndex = rawStepLabel ? formatRuleIndex(rawStepLabel) : '';

  return (
    <div className="space-y-4 pb-6">
      {/* Parent Assignment Progress Context */}
      <div className="surface-card rounded-xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-xs font-medium">
                <Zap className="w-3.5 h-3.5" strokeWidth={1.5} />
                Focus mode
              </span>
              <span className="text-xs font-mono tabular text-[var(--text-secondary)]">
                {deadlineBadge.label}
              </span>
            </div>
            <h2 className="text-sm font-medium text-[var(--text-primary)] mt-1.5 truncate">
              {assignment.assignmentTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onShowFullChecklist}
            className="shrink-0 inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 ease-craft"
          >
            <ListTodo className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
            Show full checklist
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono tabular text-[var(--text-muted)]">
            <span>
              {completedCount}/{totalCount} tasks done · {remainingCount} left
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* All Done Card or Active Focus Card */}
      {!activeSubtask ? (
        <div className="surface-card rounded-xl p-6 text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-xl border border-[var(--positive-border)] bg-[var(--positive-tint)] text-[var(--positive)] flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-medium text-[var(--text-primary)]">
              All steps complete
            </h3>
            <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
              Every task for {assignment.assignmentTitle} is checked off. Open the checklist to review or export.
            </p>
          </div>
          <button
            type="button"
            onClick={onShowFullChecklist}
            className="btn-primary inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-xs font-medium transition-colors duration-150 ease-craft"
          >
            <ListTodo className="w-4 h-4" strokeWidth={1.5} />
            Show full checklist
          </button>
        </div>
      ) : (
        <div className="surface-card rounded-xl p-4 shadow-card space-y-4">
          {/* Task Ruled-Index Heading & Estimate */}
          <div className="border-l-2 border-[var(--accent)] pl-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono tabular text-xs font-medium text-[var(--accent-ink)]">
                Step {ruleIndex}
              </span>
              <span className="text-xs font-mono tabular text-[var(--text-muted)]">
                Est.{' '}
                {formatMinutes(
                  applyBufferMinutes(
                    activeSubtask.estimatedMinutes,
                    bufferMultiplier,
                  ),
                )}
              </span>
            </div>

            <h3 className="text-base font-medium text-[var(--text-primary)] leading-snug">
              {activeSubtask.title}
            </h3>

            {activeSubtask.description && (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {activeSubtask.description}
              </p>
            )}
          </div>

          {/* Starter Boost Actions: 5-Min Warm-Up + Break Into Micro-Steps */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onStartWarmUp(activeSubtask)}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-tint)] hover:opacity-90 text-[var(--warning)] text-xs font-medium active:scale-[0.98] transition-[transform,opacity] duration-150 ease-craft"
              title="Start a low-pressure 5-minute sprint to get rolling"
            >
              <Flame className="w-4 h-4" strokeWidth={1.5} />
              5-minute warm-up
            </button>

            <button
              type="button"
              disabled={generatingMicroForId === activeSubtask.id}
              onClick={() => onGenerateMicroSteps(activeSubtask.id)}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] disabled:opacity-50 text-[var(--text-primary)] text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
              title="Split this task into concrete 5-15 minute micro-steps"
            >
              {generatingMicroForId === activeSubtask.id ? (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-ink)]" strokeWidth={1.5} />
              ) : (
                <Split className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
              )}
              {generatingMicroForId === activeSubtask.id
                ? 'Splitting'
                : 'Break into micro-steps'}
            </button>
          </div>

          {/* Built-In Subtask Timer */}
          <SubtaskTimerWidget
            subtask={activeSubtask}
            activeTimer={activeTimer}
            nowMs={nowMs}
            bufferedMinutes={applyBufferMinutes(
              activeSubtask.estimatedMinutes,
              bufferMultiplier,
            )}
            onStart={(mode, warmUp, extraMin) =>
              onStartTimer(activeSubtask, mode, warmUp, extraMin)
            }
            onPause={onPauseTimer}
            onResume={onResumeTimer}
            onReset={onResetTimer}
            onAddFiveMin={onAddFiveMin}
            onSetCountdownMinutes={onSetTimerMinutes}
            onUpdateTaskMinutes={(mins) =>
              onUpdateTaskMinutes?.(activeSubtask.id, mins)
            }
            onSwitchMode={onSwitchTimerMode}
          />

          {/* Nested Micro-Steps */}
          <MicroStepsPanel
            subtask={activeSubtask}
            isGenerating={generatingMicroForId === activeSubtask.id}
            aiError={microStepErrorById[activeSubtask.id]}
            onGenerateAI={() => onGenerateMicroSteps(activeSubtask.id)}
            onUseFallbackTemplate={() => onFallbackMicroSteps(activeSubtask.id)}
            onToggleMicroStep={(microId) =>
              onToggleMicroStep(activeSubtask.id, microId)
            }
            onAddMicroStep={(title, mins) =>
              onAddMicroStep(activeSubtask.id, title, mins)
            }
            onDeleteMicroStep={(microId) =>
              onDeleteMicroStep(activeSubtask.id, microId)
            }
            onCompleteParent={() => onDoneAndNext(activeSubtask.id)}
          />

          {/* Primary Low-Friction Controls */}
          <div className="flex items-center gap-2 pt-3 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              disabled={remainingCount <= 1}
              onClick={() => onPrevious(activeSubtask.id)}
              className="inline-flex items-center justify-center gap-1 h-9 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] disabled:opacity-40 text-[var(--text-primary)] text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
              aria-label="Previous task"
              title={
                remainingCount <= 1
                  ? 'Only one step remaining'
                  : 'Go back to the previous pending step'
              }
            >
              <ChevronLeft className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
              Prev
            </button>

            <button
              type="button"
              onClick={() => onDoneAndNext(activeSubtask.id)}
              className="btn-primary flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
            >
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
              Done &amp; next step
            </button>

            <button
              type="button"
              disabled={remainingCount <= 1}
              onClick={() => onSkip(activeSubtask.id)}
              className="inline-flex items-center justify-center gap-1 h-9 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] disabled:opacity-40 text-[var(--text-primary)] text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
              title={
                remainingCount <= 1
                  ? 'Only one step remaining'
                  : 'Cycle to another pending step'
              }
            >
              <SkipForward className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
              Skip
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
