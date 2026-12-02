import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ListChecks,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Subtask } from '../types';
import { areAllMicroStepsComplete } from '../utils/microSteps';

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
    <div className="mt-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/55 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <ListChecks className="w-3 h-3 text-brand-700 dark:text-brand-400" />
          Micro-Steps {steps.length > 0 ? `(${doneCount}/${steps.length})` : ''}
        </span>

        <div className="flex items-center gap-2">
          {!subtask.completed && (
            <button
              type="button"
              onClick={() => setAddingManual((v) => !v)}
              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-brand-700 dark:text-brand-400 hover:underline"
            >
              <Plus className="w-3 h-3" />
              Add step
            </button>
          )}
          {steps.length > 0 && !subtask.completed && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={onGenerateAI}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-brand-700 dark:hover:text-brand-400 disabled:opacity-50"
              title="Regenerate micro-steps with AI"
            >
              <Sparkles className={`w-2.5 h-2.5 ${isGenerating ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
        </div>
      </div>

      {/* AI Error + Local Fallback Action */}
      {aiError && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/85 dark:bg-amber-950/40 p-2 space-y-1.5 text-[11px] text-amber-900 dark:text-amber-200">
          <p className="leading-snug">{aiError}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onUseFallbackTemplate}
              className="px-2 py-1 rounded-md bg-brand-400 hover:bg-brand-500 text-slate-950 text-[10px] font-bold"
            >
              Generate Quick Local Steps
            </button>
            <button
              type="button"
              onClick={() => setAddingManual(true)}
              className="px-2 py-1 rounded-md border border-amber-300 dark:border-amber-700 text-[10px] font-semibold"
            >
              Type Manually
            </button>
          </div>
        </div>
      )}

      {/* Micro-Step List */}
      {steps.length > 0 && (
        <div className="space-y-1">
          {steps.map((step) => (
            <div
              key={step.id}
              className="group/micro flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white/80 dark:hover:bg-slate-900/70 transition-colors"
            >
              <button
                type="button"
                onClick={() => onToggleMicroStep(step.id)}
                aria-label={
                  step.completed
                    ? `Mark micro-step "${step.title}" incomplete`
                    : `Mark micro-step "${step.title}" complete`
                }
                className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                  step.completed
                    ? 'bg-brand-400 border-brand-500 text-slate-950'
                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-brand-500'
                }`}
              >
                {step.completed && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </button>

              <span
                className={`flex-1 text-[11px] leading-snug ${
                  step.completed
                    ? 'line-through text-slate-400 dark:text-slate-500'
                    : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {step.title}
              </span>

              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                {step.estimatedMinutes}m
              </span>

              <button
                type="button"
                onClick={() => onDeleteMicroStep(step.id)}
                className="p-0.5 text-slate-400 opacity-0 group-hover/micro:opacity-100 hover:text-rose-500 transition-opacity"
                aria-label={`Delete micro-step "${step.title}"`}
              >
                <Trash2 className="w-3 h-3" />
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
            placeholder="5-15 min concrete step..."
            autoFocus
            required
            className="flex-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          <input
            type="number"
            min={2}
            max={30}
            value={draftMins}
            onChange={(e) => setDraftMins(e.target.value)}
            className="w-12 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px] text-center font-mono"
          />
          <button
            type="submit"
            className="px-2 py-1 rounded-md bg-brand-400 hover:bg-brand-500 text-slate-950 text-[10px] font-bold"
          >
            Add
          </button>
        </form>
      )}

      {/* All Micro-Steps Complete Prompt */}
      {allDone && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-brand-500/40 bg-brand-100/80 dark:bg-brand-900/40 px-2.5 py-1.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-900 dark:text-brand-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" />
            All micro-steps finished!
          </span>
          <button
            type="button"
            onClick={onCompleteParent}
            className="px-2 py-1 rounded-md bg-brand-400 hover:bg-brand-500 text-slate-950 text-[10px] font-bold"
          >
            Complete Task
          </button>
        </div>
      )}
    </div>
  );
};
