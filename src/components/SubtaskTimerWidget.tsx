import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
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
import { DurationRuler } from './ui/DurationRuler';
import { SegmentedTabs } from './ui/SegmentedTabs';
import { TimerDisplay, TimerIcon, TimerRoot } from './ui/TimerPrimitives';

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
  onSetCountdownMinutes?: (minutes: number) => void;
  onUpdateTaskMinutes?: (minutes: number) => void;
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
  onSetCountdownMinutes,
  onUpdateTaskMinutes,
  onSwitchMode,
  onDismiss,
}) => {
  const isThisTask = activeTimer?.subtaskId === subtask.id;
  const safeBufferedMin = Math.max(1, bufferedMinutes);
  const [preferredMode, setPreferredMode] = useState<TimerMode>('countdown');
  const [preStartMinutes, setPreStartMinutes] = useState(safeBufferedMin);
  const [rulerDraftMinutes, setRulerDraftMinutes] = useState<number | null>(null);
  const [editingTime, setEditingTime] = useState<'clock' | 'estimate' | null>(null);
  const [timeDraft, setTimeDraft] = useState(String(safeBufferedMin));
  const initialDraftRef = useRef(String(safeBufferedMin));
  const skipBlurCommitRef = useRef(false);

  useEffect(() => {
    if (isThisTask && activeTimer) {
      setPreferredMode(activeTimer.mode);
      setPreStartMinutes(safeBufferedMin);
      if (activeTimer.status === 'running') {
        setRulerDraftMinutes(null);
      }
    }
  }, [isThisTask, activeTimer?.mode, activeTimer?.subtaskId, activeTimer?.status, safeBufferedMin]);

  useEffect(() => {
    setEditingTime(null);
    setRulerDraftMinutes(null);
    if (!isThisTask) {
      setPreStartMinutes(safeBufferedMin);
      setPreferredMode('countdown');
    }
  }, [subtask.id, isThisTask, safeBufferedMin]);

  const snap =
    isThisTask && activeTimer ? computeTimerSnapshot(activeTimer, nowMs) : null;

  const isRunning = Boolean(
    isThisTask && activeTimer?.status === 'running' && !snap?.isFinished,
  );
  const isFinished = Boolean(isThisTask && snap?.isFinished);
  const mode: TimerMode =
    isThisTask && activeTimer ? activeTimer.mode : preferredMode;

  const isRulerDirty =
    rulerDraftMinutes !== null && !isRunning && mode === 'countdown';

  const idleCountdownSeconds = Math.max(1, rulerDraftMinutes ?? preStartMinutes) * 60;
  const displaySeconds = isRulerDirty
    ? rulerDraftMinutes * 60
    : snap
      ? mode === 'countdown'
        ? snap.remainingSeconds
        : snap.totalElapsedSeconds
      : mode === 'stopwatch'
        ? 0
        : idleCountdownSeconds;

  const displayEstMinutes =
    isThisTask && activeTimer && mode === 'countdown'
      ? Math.max(1, Math.round(activeTimer.targetSeconds / 60))
      : mode === 'countdown'
        ? preStartMinutes
        : safeBufferedMin;
  const preStartDeltaMin = (rulerDraftMinutes ?? preStartMinutes) - safeBufferedMin;

  const totalActualSeconds =
    (subtask.actualSeconds ?? 0) + (snap ? snap.unflushedElapsedSeconds : 0);

  // Circular ring sweeps down remaining time in countdown mode, or elapsed vs budget in stopwatch
  const ringRatio = snap
    ? mode === 'countdown'
      ? Math.max(0, 1 - snap.progressRatio)
      : snap.progressRatio
    : mode === 'countdown'
      ? 1
      : 0;
  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(1, Math.max(0, ringRatio)));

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
    setPreStartMinutes((prev) => Math.min(240, prev + 5));
  };

  // Spacebar pauses/resumes/starts the timer while SubtaskTimerWidget is displayed
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.code !== 'Space' && e.key !== ' ')
      ) {
        return;
      }
      if (editingTime || document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable="true"], a, [role="tab"], [role="checkbox"], button:not([data-timer-toggle="true"])',
        )
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (!isThisTask) {
        if (rulerDraftMinutes !== null) {
          setPreStartMinutes(rulerDraftMinutes);
          setRulerDraftMinutes(null);
        }
        onStart(mode, false, preStartDeltaMin);
      } else if (isRunning) {
        onPause();
      } else {
        onResume();
      }
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () =>
      window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [
    editingTime,
    isThisTask,
    isRunning,
    mode,
    preStartDeltaMin,
    rulerDraftMinutes,
    onStart,
    onPause,
    onResume,
  ]);

  const currentClockMinutes =
    isThisTask && mode === 'countdown'
      ? Math.max(1, Math.floor((snap?.remainingSeconds ?? displaySeconds) / 60))
      : preStartMinutes;

  const confirmRulerDraft = () => {
    if (rulerDraftMinutes === null) return;
    if (isThisTask && !isRunning && mode === 'countdown') {
      onSetCountdownMinutes?.(rulerDraftMinutes);
    } else if (!isThisTask) {
      setPreStartMinutes(rulerDraftMinutes);
    }
    setRulerDraftMinutes(null);
  };

  const cancelRulerDraft = () => {
    setRulerDraftMinutes(null);
  };

  const openTimeEditor = (target: 'clock' | 'estimate') => {
    setRulerDraftMinutes(null);
    skipBlurCommitRef.current = false;
    const initial = String(
      target === 'clock' && isThisTask && mode === 'countdown'
        ? currentClockMinutes
        : displayEstMinutes,
    );
    initialDraftRef.current = initial;
    setTimeDraft(initial);
    setEditingTime(target);
  };

  const commitTimeEditor = (e?: React.FormEvent) => {
    e?.preventDefault();
    const target = editingTime;
    const trimmed = timeDraft.trim();
    if (!target || trimmed === initialDraftRef.current) {
      setEditingTime(null);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      const nextMinutes = Math.max(1, Math.min(600, Math.round(parsed)));
      if (isThisTask && !isRunning && mode === 'countdown') {
        onSetCountdownMinutes?.(nextMinutes);
      } else if (!isThisTask && mode === 'countdown') {
        setPreStartMinutes(nextMinutes);
      }
      if (!isThisTask || target === 'estimate') {
        onUpdateTaskMinutes?.(nextMinutes);
      }
    }
    setEditingTime(null);
  };

  return (
    <div
      className={`rounded-xl border p-3.5 space-y-3 transition-colors duration-150 ease-craft ${
        isFinished || isRunning
          ? 'border-[var(--accent-border)] bg-[var(--accent-tint)]'
          : 'surface-card'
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
          <SegmentedTabs<TimerMode>
            value={mode}
            onValueChange={handleModeToggle}
            size="xs"
            surface="page"
            tone="accent"
            ariaLabel="Timer mode"
            options={[
              { value: 'countdown', label: 'Timer' },
              { value: 'stopwatch', label: 'Stopwatch' },
            ]}
          />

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

      {/* Progress Ring + Clock + Controls */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <svg
            className="w-9 h-9 -rotate-90 shrink-0"
            viewBox="0 0 36 36"
            aria-hidden="true"
          >
            <circle
              cx="18"
              cy="18"
              r={ringRadius}
              fill="none"
              stroke="var(--border-hairline)"
              strokeWidth="2.5"
            />
            <circle
              cx="18"
              cy="18"
              r={ringRadius}
              fill="none"
              stroke={isFinished ? 'var(--positive)' : 'var(--accent)'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
            />
          </svg>

          <div className="space-y-1.5">
            {editingTime ? (
              <form onSubmit={commitTimeEditor} className="inline-flex">
                <TimerRoot
                  variant="active"
                  size="md"
                  className="ring-2 ring-[var(--accent-tint)] border-[var(--accent)] pr-1.5"
                >
                  <TimerIcon size="sm" running={false} />
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={timeDraft}
                    onChange={(e) => setTimeDraft(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={() => {
                      if (skipBlurCommitRef.current) {
                        skipBlurCommitRef.current = false;
                        return;
                      }
                      commitTimeEditor();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        skipBlurCommitRef.current = true;
                        setEditingTime(null);
                      }
                    }}
                    aria-label="Edit task timer minutes"
                    autoFocus
                    className="w-11 bg-transparent font-mono tabular text-base font-semibold tracking-tight leading-none text-[var(--text-primary)] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="text-xs font-mono text-[var(--text-muted)] -ml-1">
                    m
                  </span>
                  <button
                    type="submit"
                    onMouseDown={(e) => e.preventDefault()}
                    aria-label="Save task time"
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity duration-150 ease-craft"
                  >
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                  </button>
                </TimerRoot>
              </form>
            ) : !isRunning && mode === 'countdown' ? (
              <button
                type="button"
                onClick={() => openTimeEditor('clock')}
                className="rounded-full text-left focus-visible:outline-none"
                title="Click to edit timer minutes directly"
              >
                <TimerRoot
                  variant={isRulerDirty ? 'active' : isFinished ? 'positive' : 'default'}
                  size="md"
                  className={
                    isRulerDirty
                      ? 'ring-2 ring-[var(--accent-tint)] border-[var(--accent)] cursor-text'
                      : 'hover:border-[var(--accent-border)] cursor-text'
                  }
                >
                  <TimerIcon size="sm" running={false} />
                  <TimerDisplay
                    size="md"
                    time={formatTimerClock(displaySeconds)}
                    label={
                      mode === 'countdown' ? 'Time remaining' : 'Time elapsed'
                    }
                  />
                </TimerRoot>
              </button>
            ) : (
              <TimerRoot
                variant={
                  isFinished ? 'positive' : isRunning ? 'active' : 'default'
                }
                size="md"
              >
                <TimerIcon size="sm" running={isRunning} />
                <TimerDisplay
                  size="md"
                  time={formatTimerClock(displaySeconds)}
                  label={
                    mode === 'countdown' ? 'Time remaining' : 'Time elapsed'
                  }
                />
              </TimerRoot>
            )}
            <div className="flex items-center gap-1.5 text-xs font-mono tabular text-[var(--text-muted)] pl-0.5 flex-wrap">
              <Clock className="w-3 h-3 shrink-0" strokeWidth={1.5} />
              <span>Spent {formatActualTimeSpent(totalActualSeconds)} /</span>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => openTimeEditor('estimate')}
                title={
                  isRunning
                    ? 'Pause or reset to edit task time'
                    : 'Click to change overall task time'
                }
                className={`inline-flex items-center rounded px-1.5 py-0.5 border transition-colors duration-150 ease-craft ${
                  editingTime === 'estimate'
                    ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-ink)]'
                    : isRunning
                      ? 'border-transparent text-[var(--text-muted)] cursor-default'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] text-[var(--text-secondary)]'
                }`}
              >
                Est {formatMinutes(displayEstMinutes)}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {!isThisTask ? (
            <button
              type="button"
              data-timer-toggle="true"
              onClick={() => {
                if (rulerDraftMinutes !== null) {
                  setPreStartMinutes(rulerDraftMinutes);
                  setRulerDraftMinutes(null);
                }
                onStart(mode, false, preStartDeltaMin);
              }}
              className="btn-primary inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
            >
              <Play className="w-3.5 h-3.5" strokeWidth={1.5} />
              Start
            </button>
          ) : isRunning ? (
            <button
              type="button"
              data-timer-toggle="true"
              onClick={onPause}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning)] text-xs font-medium hover:opacity-90 active:scale-[0.98] transition-colors duration-150 ease-craft"
            >
              <Pause className="w-3.5 h-3.5" strokeWidth={1.5} />
              Pause
            </button>
          ) : (
            <button
              type="button"
              data-timer-toggle="true"
              onClick={onResume}
              className="btn-primary inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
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
              onClick={() => {
                setRulerDraftMinutes(null);
                onReset();
              }}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
              aria-label="Reset timer"
              title="Reset timer"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {mode === 'countdown' && (
        <DurationRuler
          value={
            rulerDraftMinutes !== null
              ? rulerDraftMinutes
              : isThisTask && activeTimer
                ? currentClockMinutes
                : preStartMinutes
          }
          displayPositionMinutes={
            isRulerDirty
              ? undefined
              : isThisTask && snap
                ? snap.remainingSeconds / 60
                : undefined
          }
          min={1}
          max={Math.max(
            240,
            isThisTask && activeTimer
              ? Math.ceil(activeTimer.targetSeconds / 60)
              : 240,
          )}
          dirty={isRulerDirty}
          onConfirm={confirmRulerDraft}
          onCancel={cancelRulerDraft}
          disabled={isRunning || (isThisTask && !onSetCountdownMinutes)}
          compact={compact}
          label="Countdown duration"
          onChange={(nextMinutes) => {
            const baseline =
              isThisTask && activeTimer ? currentClockMinutes : preStartMinutes;
            if (nextMinutes === baseline) {
              setRulerDraftMinutes(null);
              return;
            }
            setRulerDraftMinutes(nextMinutes);
          }}
        />
      )}

      {isFinished && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--positive)]">
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          Time is up. Mark this step done, resume, or add 5 minutes.
        </div>
      )}
    </div>
  );
};
