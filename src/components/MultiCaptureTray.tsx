import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Crop,
  Eye,
  Layers,
  Sparkles,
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
    <div className="rounded-xl border border-brand-500/40 dark:border-brand-400/35 bg-white dark:bg-slate-900 p-4 shadow-card space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900/40 flex items-center justify-center text-brand-700 dark:text-brand-400">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Multi-Page Capture Stitcher
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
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
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            title="Discard queued shots"
          >
            <Trash2 className="w-3 h-3" />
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
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-brand-500/50 dark:border-brand-400/40 bg-brand-50/80 dark:bg-brand-900/30 hover:bg-brand-100 dark:hover:bg-brand-900/50 disabled:opacity-45 text-brand-800 dark:text-brand-300 text-xs font-semibold transition-colors"
        >
          <Crop className="w-3.5 h-3.5" />
          + Snip Shot {shots.length + 1}
        </button>
        <button
          type="button"
          disabled={isRestrictedTab}
          onClick={onCaptureNext}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-brand-500 dark:hover:border-brand-400 disabled:opacity-45 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors"
        >
          <Camera className="w-3.5 h-3.5" />
          + Tab Shot {shots.length + 1}
        </button>
      </div>

      {/* Queued Thumbnails */}
      {shots.length > 0 && (
        <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-0.5">
          {shots.map((shot, idx) => (
            <div
              key={shot.id}
              className="group relative rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 overflow-hidden"
            >
              <img
                src={shot.imageDataUrl}
                alt={`Shot ${idx + 1}`}
                className="w-full h-24 object-cover"
              />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between px-1.5 py-1 bg-gradient-to-b from-slate-950/75 to-transparent">
                <span className="px-1.5 py-0.5 rounded bg-brand-400 text-slate-950 text-[10px] font-bold">
                  #{idx + 1} · {shot.sourceType === 'snip' ? 'Snip' : 'Tab'}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveShot(shot.id)}
                  className="p-0.5 rounded bg-slate-950/70 text-white hover:bg-rose-600 transition-colors"
                  aria-label={`Remove shot ${idx + 1}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              {shots.length > 1 && (
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 py-1 bg-gradient-to-t from-slate-950/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveShot(idx, idx - 1)}
                    className="p-1 rounded bg-slate-900/80 text-white disabled:opacity-30"
                    aria-label={`Move shot ${idx + 1} earlier`}
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === shots.length - 1}
                    onClick={() => onMoveShot(idx, idx + 1)}
                    className="p-1 rounded bg-slate-900/80 text-white disabled:opacity-30"
                    aria-label={`Move shot ${idx + 1} later`}
                  >
                    <ArrowRight className="w-3 h-3" />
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
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-700 dark:text-brand-400 hover:underline"
          >
            <Eye className="w-3.5 h-3.5" />
            {showStitchPreview ? 'Hide stitched preview' : 'Preview stitched image'}
          </button>

          {showStitchPreview && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 max-h-56 overflow-y-auto p-1">
              {stitchingPreview ? (
                <div className="h-24 flex items-center justify-center text-xs text-slate-500">
                  Stitching preview...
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
          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-400 hover:bg-brand-500 text-slate-950 text-xs font-bold shadow-sm transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          {shots.length > 1
            ? `Stitch & Analyze (${shots.length} Shots)`
            : 'Analyze Captured Shot'}
        </button>
      )}
    </div>
  );
};
