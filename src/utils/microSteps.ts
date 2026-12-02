import type { MicroStep, Subtask } from '../types';

function makeMicroId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `micro-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createMicroStep(
  title: string,
  estimatedMinutes = 10,
): MicroStep {
  const safeMins = Number.isFinite(estimatedMinutes)
    ? Math.max(2, Math.min(30, Math.round(estimatedMinutes)))
    : 10;
  return {
    id: makeMicroId(),
    title: title.trim(),
    estimatedMinutes: safeMins,
    completed: false,
  };
}

/**
 * Generates 3–4 concrete 5–15 minute micro-steps locally when offline,
 * unconfigured, or when the user chooses a quick manual/template starter.
 */
export function generateFallbackMicroSteps(subtask: Subtask): MicroStep[] {
  const total = Math.max(10, Math.round(subtask.estimatedMinutes || 25));
  const count = total >= 40 ? 4 : 3;
  const perStep = Math.max(5, Math.min(15, Math.round(total / count)));
  const shortTitle =
    subtask.title.length > 48
      ? `${subtask.title.slice(0, 45).trim()}...`
      : subtask.title;

  const templates =
    count === 4
      ? [
          `Open files & review requirements for "${shortTitle}"`,
          `Sketch quick outline or first rough pass`,
          `Complete the main section step-by-step`,
          `Quick proofread, test, and save progress`,
        ]
      : [
          `Set up workspace & scan prompt for "${shortTitle}"`,
          `Draft core deliverable for this step`,
          `Review details and mark complete`,
        ];

  return templates.map((label, idx) => ({
    id: makeMicroId(),
    title: label,
    estimatedMinutes: idx === 0 ? Math.min(10, perStep) : perStep,
    completed: false,
  }));
}

export function areAllMicroStepsComplete(microSteps?: MicroStep[]): boolean {
  return Boolean(microSteps && microSteps.length > 0 && microSteps.every((m) => m.completed));
}
