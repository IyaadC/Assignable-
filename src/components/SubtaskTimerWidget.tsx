import React, { useEffect, useState } from 'react';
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
  onStart: (mode?: TimerMode, warmUp?: boolean, extraMinutes?: number) => void;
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
  const [preferredMode, setPreferredMode] = useState<TimerMode>('countdown');
  const [preStartExtraMin, setPreStartExtraMin] = useState(0);

  useEffect(() => {
    if (isThisTask && activeTimer) {
      setPreferredMode(activeTimer.mode);
      setPreStartExtraMin(0);
    }
  }, [isThisTask, activeTimer?.mode, activeTimer?.subtaskId]);

  useEffect(() => {
    setPreStartExtraMin(0);
    if (!isThisTask) {
      setPreferredMode('countdown');
    }
  }, [subtask.id]);

  const snap =
    isThisTask && activeTimer ? computeTimerSnapshot(activeTimer, nowMs) : null;

  const isRunning = Boolean(
    isThisTask && activeTimer?.status === 'running' && !snap?.isFinished,
  );
  const isFinished = Boolean(isThisTask && snap?.isFinished);
  const mode: TimerMode =
    isThisTask && activeTimer ? activeTimer.mode : preferredMode;

  const idleCountdownSeconds = Math.max(1, bufferedMinutes + preStartExtraMin) * 60;
  const displaySeconds = snap
    ? mode === 'countdown'
      ? snap.remainingSeconds
      : snap.totalElapsedSeconds
    : mode === 'stopwatch'
      ? 0
      : idleCountdownSeconds;

  const totalActualSeconds =
    (subtask.actualSeconds ?? 0) + (snap ? snap.unflushedElapsedSeconds : 0);

  const handleModeToggle = (nextMode: TimerMode) => {
    setPreferredMode(nextMode);
    if (isThisTask) {
      onSwitchMode(nextMode);
    }
  };

  const handlePlusFiveClick = () => {
    if (isThisTask) {
      onAddFiveMin();
      return;
    }
    setPreferredMode('countdown');
    setPreStartExtraMin((prev) => prev + 5);
  };

  return (
    <div
      className={`rounded-xl border p-3 space-y-3 transition-colors duration-150 ease-craft ${
        isFinished || isRunning
          ? 'border-[var(--accent-border)] bg-[var(--accent-tint)]'
          : 'border-[var(--border-hairline)] bg-[var(--bg-page)]'
      }`}
    >
      {/* Top Row: Label + Mode + Dismiss */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          <Timer className="w-4 h-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
          <span className="text-xs font-medium text-[var(--text-primary)] truncate">
            {isThisTask && activeTimer?.isWarmUp
              ? '5-minute warm-up'
              : compact
                ? `Timer: ${subtask.title}`
                : 'Subtask timer'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-xs">
            {(['countdown', 'stopwatch'] as TimerMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeToggle(m)}
                className={`px-2 py-0.5 rounded text-xs font-medium transition-colors duration-150 ease-craft ${
                  mode === m
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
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
              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
              aria-label="Hide timer bar"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* Clock + Controls */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-baseline gap-3">
          <span className="text-2xl font-mono tabular font-medium tracking-tight text-[var(--text-primary)]">
            {formatTimerClock(displaySeconds)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular text-[var(--text-muted)]">
            <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
            Spent {formatActualTimeSpent(totalActualSeconds)} / Est{' '}
            {formatMinutes(bufferedMinutes + preStartExtraMin)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!isThisTask ? (
            <button
              type="button"
              onClick={() => onStart(mode, false, preStartExtraMin)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium shadow-soft active:scale-[0.98] transition-colors duration-150 ease-craft"
            >
              <Play className="w-3.5 h-3.5" strokeWidth={1.5} />
              Start
            </button>
          ) : isRunning ? (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning)] text-xs font-medium hover:opacity-90 active:scale-[0.98] transition-colors duration-150 ease-craft"
            >
              <Pause className="w-3.5 h-3.5" strokeWidth={1.5} />
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium shadow-soft active:scale-[0.98] transition-colors duration-150 ease-craft"
            >
              <Play className="w-3.5 h-3.5" strokeWidth={1.5} />
              {isFinished ? 'Restart' : 'Resume'}
            </button>
          )}

          <button
            type="button"
            onClick={handlePlusFiveClick}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] text-xs font-mono tabular font-medium text-[var(--text-primary)] active:scale-[0.98] transition-colors duration-150 ease-craft"
            title="Add 5 minutes to countdown timer"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
            5m
          </button>

          {isThisTask && (
            <button
              type="button"
              onClick={onReset}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
              aria-label="Reset timer"
              title="Reset timer"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {isFinished && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--accent-ink)]">
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          Time is up. Mark this step done, resume, or add 5 minutes.
        </div>
      )}
    </div>
  );
};
