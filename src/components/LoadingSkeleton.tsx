import React from 'react';
import { Loader2, X } from 'lucide-react';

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
    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-soft space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-tint)] flex items-center justify-center text-[var(--accent-ink)] shrink-0">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Analyzing assignment
            </p>
            <p className="text-xs text-[var(--accent-ink)] truncate">
              {stageLabel}
            </p>
          </div>
        </div>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="shrink-0 inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--negative-border)] bg-[var(--negative-tint)] text-[var(--negative)] text-xs font-medium hover:opacity-85 active:scale-[0.98] transition-[transform,opacity] duration-150 ease-craft"
            title="Cancel image or PDF processing"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            Cancel
          </button>
        )}
      </div>

      {previewImageUrl && (
        <div className="overflow-hidden rounded-lg border border-[var(--border-hairline)] max-h-36 bg-[var(--bg-subtle)]">
          <img
            src={previewImageUrl}
            alt="Captured assignment preview"
            className="w-full h-full object-cover opacity-85"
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
              className="flex items-center gap-3 rounded-lg border border-[var(--border-hairline)] p-2.5"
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
