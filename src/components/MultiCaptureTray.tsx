import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Crop,
  Eye,
  Layers,
  Trash2,
  X,
} from 'lucide-react';
import type { QueuedShot } from '../types';
import { stitchImagesVertically } from '../utils/imageStitcher';

interface MultiCaptureTrayProps {
  shots: QueuedShot[];
  isRestrictedTab: boolean;
  onSnipNext: () => void;
  onCaptureNext: () => void;
  onRemoveShot: (id: string) => void;
  onMoveShot: (fromIdx: number, toIdx: number) => void;
  onClearAll: () => void;
  onAnalyzeStitched: () => void;
}

export const MultiCaptureTray: React.FC<MultiCaptureTrayProps> = ({
  shots,
  isRestrictedTab,
  onSnipNext,
  onCaptureNext,
  onRemoveShot,
  onMoveShot,
  onClearAll,
  onAnalyzeStitched,
}) => {
  const [showStitchPreview, setShowStitchPreview] = useState(false);
  const [stitchedPreviewUrl, setStitchedPreviewUrl] = useState<string | null>(null);
  const [stitchingPreview, setStitchingPreview] = useState(false);

  useEffect(() => {
    if (!showStitchPreview || shots.length === 0) {
      setStitchedPreviewUrl(null);
      return;
    }

    let active = true;
    setStitchingPreview(true);
    void stitchImagesVertically(shots.map((s) => s.imageDataUrl))
      .then((res) => {
        if (active) setStitchedPreviewUrl(res.stitchedDataUrl);
      })
      .catch(() => {
        if (active) setStitchedPreviewUrl(null);
      })
      .finally(() => {
        if (active) setStitchingPreview(false);
      });

    return () => {
      active = false;
    };
  }, [showStitchPreview, shots]);

  return (
    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-soft space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-raised)] flex items-center justify-center text-[var(--text-secondary)]">
            <Layers className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div>
            <h3 className="text-xs font-medium text-[var(--text-primary)]">
              Multi-page capture stitcher
            </h3>
            <p className="text-xs text-[var(--text-muted)] tabular">
              {shots.length === 0
                ? 'Scroll & snap 2–3+ shots of a long assignment'
                : `${shots.length} ${shots.length === 1 ? 'shot' : 'shots'} ready to stitch`}
            </p>
          </div>
        </div>

        {shots.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium text-[var(--negative)] hover:bg-[var(--negative-tint)] transition-colors duration-150 ease-craft"
            title="Discard queued shots"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            Clear
          </button>
        )}
      </div>

      {/* Capture Next Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={isRestrictedTab}
          onClick={onSnipNext}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-tint)] hover:bg-[var(--bg-raised)] disabled:opacity-45 text-[var(--accent-ink)] text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
        >
          <Crop className="w-4 h-4" strokeWidth={1.5} />
          + Snip shot {shots.length + 1}
        </button>
        <button
          type="button"
          disabled={isRestrictedTab}
          onClick={onCaptureNext}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] disabled:opacity-45 text-[var(--text-primary)] text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
        >
          <Camera className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
          + Tab shot {shots.length + 1}
        </button>
      </div>

      {/* Queued Thumbnails */}
      {shots.length > 0 && (
        <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
          {shots.map((shot, idx) => (
            <div
              key={shot.id}
              className="group relative rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] overflow-hidden"
            >
              <img
                src={shot.imageDataUrl}
                alt={`Shot ${idx + 1}`}
                className="w-full h-24 object-cover"
              />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between px-1.5 py-1 bg-black/55">
                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono tabular text-[11px] font-medium">
                  #{idx + 1} · {shot.sourceType === 'snip' ? 'Snip' : 'Tab'}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveShot(shot.id)}
                  className="p-0.5 rounded bg-black/65 text-white hover:bg-[var(--negative)] transition-colors duration-150 ease-craft"
                  aria-label={`Remove shot ${idx + 1}`}
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
              {shots.length > 1 && (
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 py-1 bg-black/55">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveShot(idx, idx - 1)}
                    className="p-1 rounded bg-black/70 text-white disabled:opacity-30"
                    aria-label={`Move shot ${idx + 1} earlier`}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === shots.length - 1}
                    onClick={() => onMoveShot(idx, idx + 1)}
                    className="p-1 rounded bg-black/70 text-white disabled:opacity-30"
                    aria-label={`Move shot ${idx + 1} later`}
                  >
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Optional Stitched Preview */}
      {shots.length > 1 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowStitchPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-ink)] hover:underline"
          >
            <Eye className="w-4 h-4" strokeWidth={1.5} />
            {showStitchPreview ? 'Hide stitched preview' : 'Preview stitched image'}
          </button>

          {showStitchPreview && (
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] max-h-56 overflow-y-auto p-1">
              {stitchingPreview ? (
                <div className="h-24 flex items-center justify-center text-xs text-[var(--text-muted)]">
                  Stitching preview
                </div>
              ) : (
                stitchedPreviewUrl && (
                  <img
                    src={stitchedPreviewUrl}
                    alt="Stitched assignment preview"
                    className="w-full h-auto rounded"
                  />
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Analyze Stitched Button */}
      {shots.length > 0 && (
        <button
          type="button"
          onClick={onAnalyzeStitched}
          className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium shadow-soft active:scale-[0.98] transition-colors duration-150 ease-craft"
        >
          <Check className="w-4 h-4" strokeWidth={1.5} />
          {shots.length > 1
            ? `Stitch & analyze (${shots.length} shots)`
            : 'Analyze captured shot'}
        </button>
      )}
    </div>
  );
};
