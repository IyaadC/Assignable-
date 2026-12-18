import React from 'react';
import { FileText, Loader2, X } from 'lucide-react';
import { formatFileSize } from '../utils/formatFileSize';

export interface ActiveFileInfo {
  fileName: string;
  kind: 'pdf' | 'docx';
  fileSize?: number;
}

interface LoadingSkeletonProps {
  stageLabel: string;
  previewImageUrl?: string | null;
  activeFile?: ActiveFileInfo | null;
  onCancel?: () => void;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  stageLabel,
  previewImageUrl,
  activeFile,
  onCancel,
}) => {
  return (
    <div className="surface-card rounded-xl p-4 shadow-card space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-tint)] flex items-center justify-center text-[var(--accent-ink)] shrink-0">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Analyzing assignment
            </p>
            <p className="text-xs text-[var(--accent-ink)] truncate mt-0.5">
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

      {activeFile && (
        <div className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)] p-2.5">
          <span
            className={`w-9 h-9 shrink-0 rounded-lg border flex items-center justify-center ${
              activeFile.kind === 'pdf'
                ? 'border-[var(--negative-border)] bg-[var(--negative-tint)] text-[var(--negative)]'
                : 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-ink)]'
            }`}
          >
            <FileText className="w-4 h-4" strokeWidth={1.5} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p
                className="truncate text-xs font-medium text-[var(--text-primary)]"
                title={activeFile.fileName}
              >
                {activeFile.fileName}
              </p>
              <span className="shrink-0 text-xs font-mono tabular text-[var(--text-muted)]">
                {typeof activeFile.fileSize === 'number'
                  ? formatFileSize(activeFile.fileSize)
                  : activeFile.kind.toUpperCase()}
              </span>
            </div>
            <div
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]"
              role="progressbar"
              aria-label={`Processing ${activeFile.fileName}`}
            >
              <div className="upload-bar-shimmer h-full w-3/4 rounded-full bg-[var(--accent)]" />
            </div>
          </div>
        </div>
      )}

      {previewImageUrl && (
        <div className="overflow-hidden rounded-lg border border-[var(--border-hairline)] max-h-36 bg-[var(--bg-subtle)]">
          <img
            src={previewImageUrl}
            alt="Captured assignment preview"
            className="w-full h-full object-cover opacity-90"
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
