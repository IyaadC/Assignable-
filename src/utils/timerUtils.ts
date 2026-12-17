import type { ActiveTimerState, TimerMode } from '../types';

export interface TimerSnapshot {
  totalElapsedSeconds: number;
  remainingSeconds: number;
  unflushedElapsedSeconds: number;
  isFinished: boolean;
  progressRatio: number;
}

export function createTimerState(opts: {
  assignmentId: string;
  subtaskId: string;
  durationMinutes: number;
  mode?: TimerMode;
  autoStart?: boolean;
  isWarmUp?: boolean;
  nowMs?: number;
}): ActiveTimerState {
  const mode: TimerMode = opts.mode ?? 'countdown';
  const safeMins = Math.max(1, Math.round(opts.durationMinutes || 5));
  const targetSeconds = safeMins * 60;
  const nowMs = opts.nowMs ?? Date.now();

  return {
    assignmentId: opts.assignmentId,
    subtaskId: opts.subtaskId,
    mode,
    status: opts.autoStart === false ? 'paused' : 'running',
    targetSeconds,
    accumulatedElapsedSeconds: 0,
    flushedElapsedSeconds: 0,
    startedAtMs: opts.autoStart === false ? null : nowMs,
    isWarmUp: opts.isWarmUp,
  };
}

export function computeTimerSnapshot(
  timer: ActiveTimerState,
  nowMs: number = Date.now(),
): TimerSnapshot {
  const runningDelta =
    timer.status === 'running' && timer.startedAtMs !== null
      ? Math.max(0, Math.floor((nowMs - timer.startedAtMs) / 1000))
      : 0;

  const rawElapsed = timer.accumulatedElapsedSeconds + runningDelta;

  if (timer.mode === 'countdown') {
    const cappedElapsed = Math.min(timer.targetSeconds, rawElapsed);
    const remainingSeconds = Math.max(0, timer.targetSeconds - cappedElapsed);
    const isFinished = timer.status === 'completed' || remainingSeconds === 0;
    const unflushedElapsedSeconds = Math.max(
      0,
      cappedElapsed - timer.flushedElapsedSeconds,
    );
    const progressRatio =
      timer.targetSeconds > 0
        ? Math.min(1, cappedElapsed / timer.targetSeconds)
        : 1;

    return {
      totalElapsedSeconds: cappedElapsed,
      remainingSeconds,
      unflushedElapsedSeconds,
      isFinished,
      progressRatio,
    };
  }

  // Stopwatch mode
  const unflushedElapsedSeconds = Math.max(
    0,
    rawElapsed - timer.flushedElapsedSeconds,
  );
  const progressRatio =
    timer.targetSeconds > 0 ? Math.min(1, rawElapsed / timer.targetSeconds) : 0;

  return {
    totalElapsedSeconds: rawElapsed,
    remainingSeconds: 0,
    unflushedElapsedSeconds,
    isFinished: false,
    progressRatio,
  };
}

export function pauseTimerState(
  timer: ActiveTimerState,
  nowMs: number = Date.now(),
): { nextTimer: ActiveTimerState; deltaSecondsToRecord: number } {
  const snap = computeTimerSnapshot(timer, nowMs);
  return {
    deltaSecondsToRecord: snap.unflushedElapsedSeconds,
    nextTimer: {
      ...timer,
      status: snap.isFinished ? 'completed' : 'paused',
      accumulatedElapsedSeconds: snap.totalElapsedSeconds,
      flushedElapsedSeconds: snap.totalElapsedSeconds,
      startedAtMs: null,
    },
  };
}

export function resumeTimerState(
  timer: ActiveTimerState,
  nowMs: number = Date.now(),
): ActiveTimerState {
  if (timer.status === 'running') return timer;
  if (timer.status === 'completed' && timer.mode === 'countdown') {
    return {
      ...timer,
      status: 'running',
      accumulatedElapsedSeconds: 0,
      flushedElapsedSeconds: 0,
      startedAtMs: nowMs,
    };
  }
  return {
    ...timer,
    status: 'running',
    startedAtMs: nowMs,
  };
}

export function addMinutesToTimerState(
  timer: ActiveTimerState,
  extraMinutes: number,
  nowMs: number = Date.now(),
): { nextTimer: ActiveTimerState; deltaSecondsToRecord: number } {
  const snap = computeTimerSnapshot(timer, nowMs);
  const extraSeconds = Math.max(60, Math.round(extraMinutes * 60));
  const wasCompleted = timer.status === 'completed' || snap.isFinished;

  return {
    deltaSecondsToRecord: snap.unflushedElapsedSeconds,
    nextTimer: {
      ...timer,
      mode: 'countdown',
      status: wasCompleted ? 'running' : timer.status,
      targetSeconds: timer.targetSeconds + extraSeconds,
      accumulatedElapsedSeconds: snap.totalElapsedSeconds,
      flushedElapsedSeconds: snap.totalElapsedSeconds,
      startedAtMs:
        wasCompleted || timer.status === 'running' ? nowMs : null,
    },
  };
}

export function setRemainingMinutesOnTimerState(
  timer: ActiveTimerState,
  remainingMinutes: number,
  nowMs: number = Date.now(),
): { nextTimer: ActiveTimerState; deltaSecondsToRecord: number } {
  const snap = computeTimerSnapshot(timer, nowMs);
  const safeRemainingSeconds = Math.max(1, Math.round(remainingMinutes)) * 60;
  const elapsed =
    timer.status === 'completed' ? 0 : snap.totalElapsedSeconds;

  return {
    deltaSecondsToRecord: snap.unflushedElapsedSeconds,
    nextTimer: {
      ...timer,
      mode: 'countdown',
      status: 'paused',
      targetSeconds: elapsed + safeRemainingSeconds,
      accumulatedElapsedSeconds: elapsed,
      flushedElapsedSeconds: elapsed,
      startedAtMs: null,
    },
  };
}

export function resetTimerState(
  timer: ActiveTimerState,
  newTargetSeconds?: number,
): { nextTimer: ActiveTimerState; deltaSecondsToRecord: number } {
  const snap = computeTimerSnapshot(timer);
  return {
    deltaSecondsToRecord: snap.unflushedElapsedSeconds,
    nextTimer: {
      ...timer,
      status: 'paused',
      targetSeconds: newTargetSeconds ?? timer.targetSeconds,
      accumulatedElapsedSeconds: 0,
      flushedElapsedSeconds: 0,
      startedAtMs: null,
    },
  };
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatActualTimeSpent(actualSeconds?: number): string {
  if (!actualSeconds || actualSeconds < 10) return '0m';
  if (actualSeconds < 60) return `${Math.round(actualSeconds)}s`;
  const mins = Math.round(actualSeconds / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/**
 * Plays a soft two-tone bell chime via Web Audio API with zero extension permissions.
 */
export function playGentleTimerChime(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.12, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playTone(587.33, 0, 0.35); // D5
    playTone(880.0, 0.16, 0.55); // A5

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore autoplay restrictions cleanly
  }
}
