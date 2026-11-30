import React from 'react';
import { Sparkles } from 'lucide-react';

interface LoadingSkeletonProps {
  stageLabel: string;
  previewImageUrl?: string | null;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  stageLabel,
  previewImageUrl,
}) => {
  return (
    <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-500/25 bg-white dark:bg-slate-900 p-4 shadow-card space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
          <Sparkles className="w-5 h-5 animate-pulse" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Analyzing Assignment
          </p>
          <p className="text-xs text-indigo-600 dark:text-indigo-400 truncate">
            {stageLabel}
          </p>
        </div>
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
