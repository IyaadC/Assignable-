import type { Subtask } from '../types';

export interface FocusSelectionResult {
  activeSubtask: Subtask | null;
  skippedIds: string[];
  remainingCount: number;
}

/**
 * Resolves which incomplete subtask should be spotlighted in Single-Task Focus Mode.
 * Prioritizes `preferredId` if still incomplete & not skipped, then the next unskipped
 * incomplete task, cycling cleanly back through skipped tasks when needed.
 */
export function resolveFocusSubtask(
  subtasks: Subtask[],
  preferredId: string | null,
  skippedIds: string[],
): FocusSelectionResult {
  const incomplete = subtasks.filter((s) => !s.completed);
  if (incomplete.length === 0) {
    return { activeSubtask: null, skippedIds: [], remainingCount: 0 };
  }

  const skippedSet = new Set(skippedIds);

  if (preferredId) {
    const preferred = incomplete.find((s) => s.id === preferredId);
    if (preferred && !skippedSet.has(preferred.id)) {
      return {
        activeSubtask: preferred,
        skippedIds: skippedIds.filter((id) => incomplete.some((s) => s.id === id)),
        remainingCount: incomplete.length,
      };
    }
  }

  const unskipped = incomplete.find((s) => !skippedSet.has(s.id));
  if (unskipped) {
    return {
      activeSubtask: unskipped,
      skippedIds: skippedIds.filter((id) => incomplete.some((s) => s.id === id)),
      remainingCount: incomplete.length,
    };
  }

  // Every incomplete task was skipped once — cycle cleanly back to the first incomplete task
  const cycled = incomplete.find((s) => s.id !== preferredId) ?? incomplete[0];
  return {
    activeSubtask: cycled,
    skippedIds: [],
    remainingCount: incomplete.length,
  };
}

/**
 * Marks the active focus task complete and returns the updated subtask array
 * along with the next incomplete subtask to spotlight.
 */
export function completeAndAdvanceFocus(
  subtasks: Subtask[],
  completedId: string,
  skippedIds: string[],
): {
  subtasks: Subtask[];
  nextSubtask: Subtask | null;
  skippedIds: string[];
  remainingCount: number;
} {
  const updatedSubtasks = subtasks.map((s) =>
    s.id === completedId ? { ...s, completed: true } : s,
  );
  const nextSkipped = skippedIds.filter((id) => id !== completedId);
  const next = resolveFocusSubtask(updatedSubtasks, null, nextSkipped);

  return {
    subtasks: updatedSubtasks,
    nextSubtask: next.activeSubtask,
    skippedIds: next.skippedIds,
    remainingCount: next.remainingCount,
  };
}

/**
 * Cycles past `currentId` without marking it done so the user can return to it later.
 */
export function skipCurrentFocusSubtask(
  subtasks: Subtask[],
  currentId: string,
  skippedIds: string[],
): FocusSelectionResult {
  const incomplete = subtasks.filter((s) => !s.completed);
  if (incomplete.length <= 1) {
    return {
      activeSubtask: incomplete[0] ?? null,
      skippedIds: [],
      remainingCount: incomplete.length,
    };
  }

  const nextSkipped = skippedIds.includes(currentId)
    ? skippedIds
    : [...skippedIds, currentId];

  return resolveFocusSubtask(subtasks, null, nextSkipped);
}

/**
 * Steps backward to the previous incomplete subtask (wrapping cleanly around)
 * and un-skips it if it was previously skipped so navigation works both ways.
 */
export function previousFocusSubtask(
  subtasks: Subtask[],
  currentId: string,
  skippedIds: string[],
): FocusSelectionResult {
  const incomplete = subtasks.filter((s) => !s.completed);
  if (incomplete.length === 0) {
    return { activeSubtask: null, skippedIds: [], remainingCount: 0 };
  }
  if (incomplete.length === 1) {
    return {
      activeSubtask: incomplete[0],
      skippedIds: [],
      remainingCount: 1,
    };
  }

  const currentIdx = incomplete.findIndex((s) => s.id === currentId);
  const prevIdx =
    currentIdx > 0 ? currentIdx - 1 : incomplete.length - 1;
  const prevTask = incomplete[prevIdx];
  const nextSkipped = skippedIds.filter((id) => id !== prevTask.id);

  return resolveFocusSubtask(subtasks, prevTask.id, nextSkipped);
}
