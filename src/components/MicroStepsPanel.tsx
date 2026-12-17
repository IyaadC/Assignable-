import React, { useState } from 'react';
import {
  CheckCircle2,
  ListChecks,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { Subtask } from '../types';
import { areAllMicroStepsComplete } from '../utils/microSteps';
import {
  AnimatedCheckbox,
  AnimatedStrikeText,
  ChecklistCounterPill,
} from './ui/ChecklistPrimitives';

interface MicroStepsPanelProps {
  subtask: Subtask;
  isGenerating: boolean;
  aiError?: string | null;
  onGenerateAI: () => void;
  onUseFallbackTemplate: () => void;
  onToggleMicroStep: (microId: string) => void;
  onAddMicroStep: (title: string, minutes: number) => void;
  onDeleteMicroStep: (microId: string) => void;
  onCompleteParent: () => void;
}

export const MicroStepsPanel: React.FC<MicroStepsPanelProps> = ({
  subtask,
  isGenerating,
  aiError,
  onGenerateAI,
  onUseFallbackTemplate,
  onToggleMicroStep,
  onAddMicroStep,
  onDeleteMicroStep,
  onCompleteParent,
}) => {
  const [addingManual, setAddingManual] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftMins, setDraftMins] = useState('10');

  const steps = subtask.microSteps ?? [];
  const doneCount = steps.filter((s) => s.completed).length;
  const microPct = steps.length > 0 ? Math.round((doneCount / steps.length) * 100) : 0;
  const allDone = areAllMicroStepsComplete(steps) && !subtask.completed;

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftTitle.trim();
    if (!trimmed) return;
    const mins = Number(draftMins) || 10;
    onAddMicroStep(trimmed, mins);
    setDraftTitle('');
    setDraftMins('10');
    setAddingManual(false);
  };

  if (steps.length === 0 && !aiError && !addingManual) {
    return null;
  }

  return (
    <div className="mt-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
          <ListChecks className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
          <span>Micro-steps</span>
          {steps.length > 0 && (
            <ChecklistCounterPill completed={doneCount} total={steps.length} />
          )}
        </span>

        <div className="flex items-center gap-3">
          {!subtask.completed && (
            <button
              type="button"
              onClick={() => setAddingManual((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-ink)] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
              Add step
            </button>
          )}
          {steps.length > 0 && !subtask.completed && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={onGenerateAI}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50 transition-colors duration-150 ease-craft"
              title="Regenerate micro-steps with AI"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`}
                strokeWidth={1.5}
              />
              Refresh
            </button>
          )}
        </div>
      </div>

      {/* AI Error + Local Fallback Action */}
      {aiError && (
        <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-tint)] p-2.5 space-y-2 text-xs text-[var(--text-primary)]">
          <p className="leading-snug text-[var(--warning)]">{aiError}</p>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onUseFallbackTemplate}
              className="h-7 px-2.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium transition-colors duration-150 ease-craft"
            >
              Generate quick local steps
            </button>
            <button
              type="button"
              onClick={() => setAddingManual(true)}
              className="h-7 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
            >
              Type manually
            </button>
          </div>
        </div>
      )}

      {steps.length > 0 && (
        <div className="h-1 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
          <div
            className="h-full rounded-full transition-[width,background-color] duration-300 ease-craft"
            style={{
              width: `${microPct}%`,
              backgroundColor:
                microPct === 100 ? 'var(--positive)' : 'var(--accent)',
            }}
          />
        </div>
      )}

      {/* Micro-Step List */}
      {steps.length > 0 && (
        <div className="space-y-1">
          {steps.map((step) => (
            <div
              key={step.id}
              className="group/micro flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-[var(--bg-surface)] transition-colors duration-150 ease-craft"
            >
              <AnimatedCheckbox
                size="sm"
                checked={step.completed}
                onToggle={() => onToggleMicroStep(step.id)}
                ariaLabel={
                  step.completed
                    ? `Mark micro-step "${step.title}" incomplete`
                    : `Mark micro-step "${step.title}" complete`
                }
              />

              <span className="flex-1 min-w-0 text-xs leading-snug">
                <AnimatedStrikeText text={step.title} completed={step.completed} />
              </span>

              <span className="text-xs font-mono tabular text-[var(--text-muted)] shrink-0">
                {step.estimatedMinutes}m
              </span>

              <button
                type="button"
                onClick={() => onDeleteMicroStep(step.id)}
                className="p-1 rounded text-[var(--text-muted)] opacity-45 group-hover/micro:opacity-100 focus-visible:opacity-100 hover:text-[var(--negative)] transition-[opacity,color] duration-150 ease-craft"
                aria-label={`Delete micro-step "${step.title}"`}
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Manual Micro-Step Form */}
      {addingManual && (
        <form onSubmit={handleAddSubmit} className="flex items-center gap-1.5 pt-1">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Concrete 5-15 min step"
            autoFocus
            required
            className="flex-1 h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <input
            type="number"
            min={2}
            max={30}
            value={draftMins}
            onChange={(e) => setDraftMins(e.target.value)}
            className="w-12 h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-xs text-center font-mono tabular text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <button
            type="submit"
            className="h-8 px-3 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium transition-colors duration-150 ease-craft"
          >
            Add
          </button>
        </form>
      )}

      {/* All Micro-Steps Complete Prompt */}
      {allDone && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-tint)] px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-ink)]">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            All micro-steps finished
          </span>
          <button
            type="button"
            onClick={onCompleteParent}
            className="h-7 px-2.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium transition-colors duration-150 ease-craft"
          >
            Complete task
          </button>
        </div>
      )}
    </div>
  );
};
