import type {
  ActiveTimerState,
  Assignment,
  BufferMultiplier,
  PendingIngestion,
  QueuedShot,
  UserSettings,
} from '../types';
import { getBrowser } from './browserApi';

export const STORAGE_KEYS = {
  ASSIGNMENTS: 'assignable_assignments',
  SETTINGS: 'assignable_settings',
  PENDING_INGESTION: 'assignable_pending_ingestion',
  SELECTED_ASSIGNMENT_ID: 'assignable_selected_id',
  MULTI_CAPTURE_MODE: 'assignable_multi_capture_mode',
  QUEUED_SHOTS: 'assignable_queued_shots',
  ACTIVE_TIMER: 'assignable_active_timer',
  FOCUS_MODE_BY_ASSIGNMENT: 'assignable_focus_mode_by_assignment',
} as const;

export const DEFAULT_SETTINGS: UserSettings = {
  provider: 'gemini',
  apiKeys: {
    gemini: '',
    openai: '',
    openrouter: '',
    mistral: '',
    builtin: '',
  },
  models: {
    gemini: 'gemini-2.5-flash',
    openai: 'gpt-4o-mini',
    openrouter: 'openrouter/free',
    mistral: 'mistral-small-latest',
    builtin: 'gemini-nano',
  },
  preferBuiltInAi: true,
  geminiAutoFallback: true,
  geminiFallbackOnRateLimit: true,
  bufferMultiplier: 1.0,
  theme: 'system',
  defaultFocusMode: false,
  timerSoundEnabled: true,
};

const memoryFallback = new Map<string, unknown>();

async function storageGet<T>(key: string): Promise<T | undefined> {
  const b = await getBrowser();
  if (b?.storage?.local) {
    const result = await b.storage.local.get(key);
    return result[key] as T | undefined;
  }
  return memoryFallback.get(key) as T | undefined;
}

async function storageSet(values: Record<string, unknown>): Promise<void> {
  const b = await getBrowser();
  if (b?.storage?.local) {
    await b.storage.local.set(values);
    return;
  }
  for (const [k, v] of Object.entries(values)) {
    memoryFallback.set(k, v);
  }
}

async function storageRemove(key: string): Promise<void> {
  const b = await getBrowser();
  if (b?.storage?.local) {
    await b.storage.local.remove(key);
    return;
  }
  memoryFallback.delete(key);
}

export async function getAssignments(): Promise<Assignment[]> {
  const stored = await storageGet<Assignment[]>(STORAGE_KEYS.ASSIGNMENTS);
  if (!Array.isArray(stored)) return [];
  return stored;
}

export async function saveAssignments(assignments: Assignment[]): Promise<void> {
  await storageSet({ [STORAGE_KEYS.ASSIGNMENTS]: assignments });
}

export async function upsertAssignment(assignment: Assignment): Promise<Assignment[]> {
  const existing = await getAssignments();
  const idx = existing.findIndex((a) => a.id === assignment.id);
  const next =
    idx >= 0
      ? existing.map((a, i) => (i === idx ? assignment : a))
      : [assignment, ...existing];
  await saveAssignments(next);
  return next;
}

export async function deleteAssignment(id: string): Promise<Assignment[]> {
  const existing = await getAssignments();
  const next = existing.filter((a) => a.id !== id);
  await saveAssignments(next);
  const focusMap = await getFocusModeByAssignment();
  if (id in focusMap) {
    const { [id]: _removed, ...rest } = focusMap;
    await storageSet({ [STORAGE_KEYS.FOCUS_MODE_BY_ASSIGNMENT]: rest });
  }
  return next;
}

export const MIN_BUFFER_MULTIPLIER = 0.25;
export const MAX_BUFFER_MULTIPLIER = 4.0;

export function normalizeBufferMultiplier(
  value: unknown,
  fallback: BufferMultiplier = DEFAULT_SETTINGS.bufferMultiplier,
): BufferMultiplier {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return fallback;
  }
  const clamped = Math.min(
    MAX_BUFFER_MULTIPLIER,
    Math.max(MIN_BUFFER_MULTIPLIER, num),
  );
  return Math.round(clamped * 100) / 100;
}

export async function getSettings(): Promise<UserSettings> {
  const stored = await storageGet<Partial<UserSettings>>(STORAGE_KEYS.SETTINGS);
  if (!stored) return structuredClone(DEFAULT_SETTINGS);
  return {
    provider: stored.provider ?? DEFAULT_SETTINGS.provider,
    apiKeys: {
      gemini: stored.apiKeys?.gemini ?? '',
      openai: stored.apiKeys?.openai ?? '',
      openrouter: stored.apiKeys?.openrouter ?? '',
      mistral: stored.apiKeys?.mistral ?? '',
      builtin: '',
    },
    models: {
      gemini: stored.models?.gemini ?? DEFAULT_SETTINGS.models.gemini,
      openai: stored.models?.openai ?? DEFAULT_SETTINGS.models.openai,
      openrouter: stored.models?.openrouter ?? DEFAULT_SETTINGS.models.openrouter,
      mistral: stored.models?.mistral ?? DEFAULT_SETTINGS.models.mistral,
      builtin: 'gemini-nano',
    },
    preferBuiltInAi:
      stored.preferBuiltInAi ?? DEFAULT_SETTINGS.preferBuiltInAi,
    geminiAutoFallback:
      stored.geminiAutoFallback ?? DEFAULT_SETTINGS.geminiAutoFallback,
    geminiFallbackOnRateLimit:
      stored.geminiFallbackOnRateLimit ??
      DEFAULT_SETTINGS.geminiFallbackOnRateLimit,
    bufferMultiplier: normalizeBufferMultiplier(
      stored.bufferMultiplier,
      DEFAULT_SETTINGS.bufferMultiplier,
    ),
    theme: stored.theme ?? DEFAULT_SETTINGS.theme,
    defaultFocusMode:
      stored.defaultFocusMode ?? DEFAULT_SETTINGS.defaultFocusMode,
    timerSoundEnabled:
      stored.timerSoundEnabled ?? DEFAULT_SETTINGS.timerSoundEnabled,
  };
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  await storageSet({
    [STORAGE_KEYS.SETTINGS]: {
      ...settings,
      bufferMultiplier: normalizeBufferMultiplier(settings.bufferMultiplier),
    },
  });
}

export async function getPendingIngestion(): Promise<PendingIngestion | null> {
  const stored = await storageGet<PendingIngestion>(STORAGE_KEYS.PENDING_INGESTION);
  return stored ?? null;
}

export async function consumePendingIngestion(): Promise<PendingIngestion | null> {
  const pending = await getPendingIngestion();
  if (pending) {
    await storageRemove(STORAGE_KEYS.PENDING_INGESTION);
  }
  return pending;
}

export async function clearPendingIngestion(): Promise<void> {
  await storageRemove(STORAGE_KEYS.PENDING_INGESTION);
}

export async function getMultiCaptureMode(): Promise<boolean> {
  const stored = await storageGet<boolean>(STORAGE_KEYS.MULTI_CAPTURE_MODE);
  return stored === undefined ? true : Boolean(stored);
}

export async function setMultiCaptureMode(enabled: boolean): Promise<void> {
  await storageSet({ [STORAGE_KEYS.MULTI_CAPTURE_MODE]: enabled });
}

export async function getFocusModeByAssignment(): Promise<Record<string, boolean>> {
  const stored = await storageGet<Record<string, boolean>>(
    STORAGE_KEYS.FOCUS_MODE_BY_ASSIGNMENT,
  );
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return {};
  }
  return stored;
}

export async function setAssignmentFocusMode(
  assignmentId: string,
  enabled: boolean,
): Promise<Record<string, boolean>> {
  const current = await getFocusModeByAssignment();
  const next = { ...current, [assignmentId]: enabled };
  await storageSet({ [STORAGE_KEYS.FOCUS_MODE_BY_ASSIGNMENT]: next });
  return next;
}

export async function getQueuedShots(): Promise<QueuedShot[]> {
  const stored = await storageGet<QueuedShot[]>(STORAGE_KEYS.QUEUED_SHOTS);
  return Array.isArray(stored) ? stored : [];
}

export async function saveQueuedShots(shots: QueuedShot[]): Promise<void> {
  await storageSet({ [STORAGE_KEYS.QUEUED_SHOTS]: shots });
}

export async function clearQueuedShots(): Promise<void> {
  await storageRemove(STORAGE_KEYS.QUEUED_SHOTS);
}

export async function getActiveTimer(): Promise<ActiveTimerState | null> {
  const stored = await storageGet<ActiveTimerState>(STORAGE_KEYS.ACTIVE_TIMER);
  if (!stored || !stored.assignmentId || !stored.subtaskId) return null;
  return stored;
}

export async function saveActiveTimer(timer: ActiveTimerState): Promise<void> {
  await storageSet({ [STORAGE_KEYS.ACTIVE_TIMER]: timer });
}

export async function clearActiveTimer(): Promise<void> {
  await storageRemove(STORAGE_KEYS.ACTIVE_TIMER);
}

export function applyBufferMinutes(
  minutes: number,
  multiplier: BufferMultiplier,
): number {
  const safe = Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
  if (safe === 0) return 0;
  const safeMultiplier = normalizeBufferMultiplier(multiplier, 1.0);
  return Math.max(1, Math.round(safe * safeMultiplier));
}
