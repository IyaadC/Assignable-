import React from 'react';
import { Sparkles, X } from 'lucide-react';

interface LoadingSkeletonProps {
  stageLabel: string;
  previewImageUrl?: string | null;
  onCancel?: () => void;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  stageLabel,
  previewImageUrl,
  onCancel,
}) => {
  return (
    <div className="rounded-xl border border-brand-500/40 dark:border-brand-400/35 bg-white dark:bg-slate-900 p-4 shadow-card space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg bg-brand-100 dark:bg-brand-900/40 flex items-center justify-center text-brand-700 dark:text-brand-400 shrink-0">
            <Sparkles className="w-5 h-5 animate-pulse" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Analyzing Assignment
            </p>
            <p className="text-xs text-brand-700 dark:text-brand-400 truncate">
              {stageLabel}
            </p>
          </div>
        </div>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/80 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-xs font-semibold transition-colors"
            title="Cancel image or PDF processing"
          >
            <X className="w-3.5 h-3.5" />
            Cancel
          </button>
        )}
      </div>

      {previewImageUrl && (
        <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 max-h-36 bg-slate-100 dark:bg-slate-950">
          <img
            src={previewImageUrl}
            alt="Captured assignment preview"
            className="w-full h-full object-cover opacity-80"
          />
        </div>
      )}

      <div className="space-y-2.5 pt-1">
        <div className="h-4 w-3/4 rounded-md animate-shimmer" />
        <div className="h-3 w-1/2 rounded-md animate-shimmer" />
        <div className="pt-2 space-y-2">
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="flex items-center gap-2.5 rounded-lg border border-slate-100 dark:border-slate-800/80 p-2.5"
            >
              <div className="w-4 h-4 rounded animate-shimmer shrink-0" />
              <div className="h-3.5 flex-1 rounded animate-shimmer" />
              <div className="w-10 h-4 rounded animate-shimmer shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
