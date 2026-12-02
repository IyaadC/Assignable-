import React from 'react';
import {
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  X,
} from 'lucide-react';
import type { ActiveTimerState, Subtask, TimerMode } from '../types';
import { formatMinutes } from '../utils/dateUtils';
import {
  computeTimerSnapshot,
  formatActualTimeSpent,
  formatTimerClock,
} from '../utils/timerUtils';

interface SubtaskTimerWidgetProps {
  subtask: Subtask;
  activeTimer: ActiveTimerState | null;
  nowMs: number;
  bufferedMinutes: number;
  compact?: boolean;
  onStart: (mode?: TimerMode, warmUp?: boolean) => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onAddFiveMin: () => void;
  onSwitchMode: (mode: TimerMode) => void;
  onDismiss?: () => void;
}

export const SubtaskTimerWidget: React.FC<SubtaskTimerWidgetProps> = ({
  subtask,
  activeTimer,
  nowMs,
  bufferedMinutes,
  compact = false,
  onStart,
  onPause,
  onResume,
  onReset,
  onAddFiveMin,
  onSwitchMode,
  onDismiss,
}) => {
  const isThisTask = activeTimer?.subtaskId === subtask.id;
  const snap = isThisTask && activeTimer ? computeTimerSnapshot(activeTimer, nowMs) : null;

  const isRunning = Boolean(isThisTask && activeTimer?.status === 'running' && !snap?.isFinished);
  const isFinished = Boolean(isThisTask && snap?.isFinished);
  const mode: TimerMode = isThisTask && activeTimer ? activeTimer.mode : 'countdown';

  const displaySeconds = snap
    ? mode === 'countdown'
      ? snap.remainingSeconds
      : snap.totalElapsedSeconds
    : Math.max(1, bufferedMinutes) * 60;

  const totalActualSeconds =
    (subtask.actualSeconds ?? 0) + (snap ? snap.unflushedElapsedSeconds : 0);

  return (
    <div
      className={`rounded-xl border p-3 space-y-2.5 transition-all ${
        isFinished
          ? 'border-brand-500 bg-brand-50 dark:bg-emerald-950/40'
          : isRunning
            ? 'border-brand-500/60 dark:border-brand-400/50 bg-brand-50/50 dark:bg-emerald-950/25'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
      }`}
    >
      {/* Top Row: Label + Mode + Dismiss */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-1.5">
          <Timer className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400 shrink-0" />
          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
            {isThisTask && activeTimer?.isWarmUp
              ? '5-Min Warm-Up'
              : compact
                ? `Timer: ${subtask.title}`
                : 'Subtask Timer'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-[10px] font-semibold">
            {(['countdown', 'stopwatch'] as TimerMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSwitchMode(m)}
                className={`px-1.5 py-0.5 capitalize transition-colors ${
                  mode === m
                    ? 'bg-brand-400 text-slate-950'
                    : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                }`}
              >
                {m === 'countdown' ? 'Timer' : 'Stopwatch'}
              </button>
            ))}
          </div>

          {onDismiss && !isRunning && (
            <button
              type="button"
              onClick={onDismiss}
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Hide timer bar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Clock + Controls */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-baseline gap-2.5">
          <span className="text-2xl font-mono font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {formatTimerClock(displaySeconds)}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            <Clock className="w-2.5 h-2.5" />
            Spent {formatActualTimeSpent(totalActualSeconds)} / Est{' '}
            {formatMinutes(bufferedMinutes)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!isThisTask ? (
            <button
              type="button"
              onClick={() => onStart(mode, false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-400 hover:bg-brand-500 text-slate-950 text-xs font-bold shadow-sm transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Start
            </button>
          ) : isRunning ? (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold shadow-sm transition-colors"
            >
              <Pause className="w-3.5 h-3.5 fill-current" />
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-400 hover:bg-brand-500 text-slate-950 text-xs font-bold shadow-sm transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {isFinished ? 'Restart' : 'Resume'}
            </button>
          )}

          <button
            type="button"
            onClick={onAddFiveMin}
            className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-brand-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
            title="Add 5 minutes to timer"
          >
            <Plus className="w-3 h-3" />
            5m
          </button>

          {isThisTask && (
            <button
              type="button"
              onClick={onReset}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              aria-label="Reset timer"
              title="Reset timer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar for Countdown */}
      {mode === 'countdown' && snap && (
        <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-brand-500 dark:bg-brand-400 transition-all duration-500"
            style={{ width: `${Math.round(snap.progressRatio * 100)}%` }}
          />
        </div>
      )}

      {/* Completion Cue */}
      {isFinished && (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-800 dark:text-brand-300">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            Time&apos;s up! Wrap up this step or tap <strong>+5m</strong> if you need a bit more time.
          </span>
        </div>
      )}
    </div>
  );
};
