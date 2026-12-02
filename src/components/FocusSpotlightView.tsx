import React from 'react';
import {
  CheckCircle2,
  Flame,
  ListTodo,
  SkipForward,
  Sparkles,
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
import { groupSubtasksForDisplay } from '../utils/subtaskGrouping';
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
  onSkip: (subtaskId: string) => void;
  onShowFullChecklist: () => void;
  onStartWarmUp: (subtask: Subtask) => void;
  onStartTimer: (subtask: Subtask, mode?: TimerMode, warmUp?: boolean) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onAddFiveMin: () => void;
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
  onSkip,
  onShowFullChecklist,
  onStartWarmUp,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onAddFiveMin,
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
  const stepLabel = activeSubtask
    ? displayGroups
        .flatMap((g) => g.items)
        .find((i) => i.subtask.id === activeSubtask.id)?.stepLabel ?? 'Focus Step'
    : '';

  return (
    <div className="space-y-4 pb-6">
      {/* Parent Assignment Progress Context */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-soft space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-400 text-slate-950 text-[10px] font-bold uppercase tracking-wider">
                <Zap className="w-2.5 h-2.5 fill-current" />
                Focus Mode
              </span>
              <span className="text-[11px] font-semibold text-brand-700 dark:text-brand-400">
                {deadlineBadge.label}
              </span>
            </div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1 truncate">
              {assignment.assignmentTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onShowFullChecklist}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-brand-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <ListTodo className="w-3.5 h-3.5" />
            Show Full Checklist
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            <span>
              {completedCount}/{totalCount} tasks done · {remainingCount} left
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-brand-500 dark:bg-brand-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* All Done Celebration or Active Step Spotlight */}
      {!activeSubtask ? (
        <div className="rounded-2xl border border-brand-500/40 bg-brand-50/70 dark:bg-emerald-950/30 p-6 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-brand-400 text-slate-950 flex items-center justify-center shadow-sm">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Every step is complete!
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Nice work finishing <strong>{assignment.assignmentTitle}</strong>. Review your full checklist or export your work.
            </p>
          </div>
          <button
            type="button"
            onClick={onShowFullChecklist}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-400 hover:bg-brand-500 text-slate-950 text-xs font-bold shadow-sm transition-colors"
          >
            <ListTodo className="w-4 h-4" />
            Show Full Checklist
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-brand-500/45 dark:border-brand-400/35 bg-white dark:bg-slate-900 p-4 shadow-card space-y-4">
          {/* Task Heading & Estimate */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded-md bg-brand-100 dark:bg-brand-900/45 text-brand-800 dark:text-brand-300 text-[10px] font-bold uppercase tracking-wider">
                {stepLabel}
              </span>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Est.{' '}
                {formatMinutes(
                  applyBufferMinutes(
                    activeSubtask.estimatedMinutes,
                    bufferMultiplier,
                  ),
                )}
              </span>
            </div>

            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
              {activeSubtask.title}
            </h3>

            {activeSubtask.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeSubtask.description}
              </p>
            )}
          </div>

          {/* Starter Boost Actions: 5-Min Warm-Up + Break Into Micro-Steps */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onStartWarmUp(activeSubtask)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/85 dark:bg-amber-950/35 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs font-semibold transition-colors"
              title="Start a low-pressure 5-minute sprint just to get rolling"
            >
              <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              5-Minute Warm-Up
            </button>

            <button
              type="button"
              disabled={generatingMicroForId === activeSubtask.id}
              onClick={() => onGenerateMicroSteps(activeSubtask.id)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-brand-500/40 dark:border-brand-400/35 bg-brand-50/80 dark:bg-brand-900/30 hover:bg-brand-100 dark:hover:bg-brand-900/50 disabled:opacity-50 text-brand-800 dark:text-brand-300 text-xs font-semibold transition-colors"
              title="Split this task into tiny 5-15 minute micro-steps"
            >
              <Sparkles
                className={`w-3.5 h-3.5 ${
                  generatingMicroForId === activeSubtask.id ? 'animate-spin' : ''
                }`}
              />
              {generatingMicroForId === activeSubtask.id
                ? 'Splitting...'
                : 'Break Into Micro-Steps'}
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
            onStart={(mode, warmUp) => onStartTimer(activeSubtask, mode, warmUp)}
            onPause={onPauseTimer}
            onResume={onResumeTimer}
            onReset={onResetTimer}
            onAddFiveMin={onAddFiveMin}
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
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onDoneAndNext(activeSubtask.id)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-400 hover:bg-brand-500 text-slate-950 text-xs font-bold shadow-sm transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Done &amp; Next Step
            </button>

            <button
              type="button"
              disabled={remainingCount <= 1}
              onClick={() => onSkip(activeSubtask.id)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-brand-500 disabled:opacity-40 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors"
              title={
                remainingCount <= 1
                  ? 'Only one step left!'
                  : 'Cycle to another pending step'
              }
            >
              <SkipForward className="w-3.5 h-3.5" />
              Skip for Now
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
