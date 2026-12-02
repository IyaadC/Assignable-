import React, { useEffect, useState } from 'react';
import { Check, FileText, Sparkles, X } from 'lucide-react';
import type { InspectedPage } from '../types';
import {
  formatPageSelectionRange,
  parsePageSelectionInput,
} from '../utils/pageSelection';

interface DocumentSelectorCardProps {
  fileName: string;
  docType: 'pdf' | 'docx';
  totalPages: number;
  pages: InspectedPage[];
  onAnalyzeSelected: (selectedPages: number[]) => void;
  onCancel: () => void;
}

export const DocumentSelectorCard: React.FC<DocumentSelectorCardProps> = ({
  fileName,
  docType,
  totalPages,
  pages,
  onAnalyzeSelected,
  onCancel,
}) => {
  const defaultSelection = pages.map((p) => p.pageNumber);
  const [selectedPages, setSelectedPages] = useState<number[]>(defaultSelection);
  const [rangeInput, setRangeInput] = useState(() =>
    formatPageSelectionRange(defaultSelection),
  );

  useEffect(() => {
    const all = pages.map((p) => p.pageNumber);
    setSelectedPages(all);
    setRangeInput(formatPageSelectionRange(all));
  }, [pages]);

  const inspectedMax = pages.length;
  const unitLabel = docType === 'pdf' ? 'Page' : 'Section';

  const updateSelected = (next: number[]) => {
    const sorted = Array.from(new Set(next)).sort((a, b) => a - b);
    setSelectedPages(sorted);
    setRangeInput(formatPageSelectionRange(sorted));
  };

  const togglePage = (pageNum: number) => {
    if (selectedPages.includes(pageNum)) {
      updateSelected(selectedPages.filter((p) => p !== pageNum));
    } else {
      updateSelected([...selectedPages, pageNum]);
    }
  };

  const handleRangeChange = (value: string) => {
    setRangeInput(value);
    const parsed = parsePageSelectionInput(value, totalPages);
    setSelectedPages(parsed);
  };

  return (
    <div className="rounded-xl border border-brand-500/40 dark:border-brand-400/35 bg-white dark:bg-slate-900 p-4 shadow-card space-y-3.5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900/40 flex items-center justify-center text-brand-700 dark:text-brand-400 shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded bg-brand-400 text-slate-950 text-[10px] font-bold uppercase">
                {docType}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {totalPages} {totalPages === 1 ? unitLabel.toLowerCase() : `${unitLabel.toLowerCase()}s`}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
              {fileName}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Cancel document selection"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Range Input + Quick Controls */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="page-range-input"
            className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            Select {unitLabel.toLowerCase()}s (e.g. 1-3, 5)
          </label>
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => updateSelected(pages.map((p) => p.pageNumber))}
              className="text-brand-700 dark:text-brand-400 hover:underline"
            >
              All
            </button>
            <button
              type="button"
              onClick={() => updateSelected([])}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline"
            >
              None
            </button>
          </div>
        </div>

        <input
          id="page-range-input"
          type="text"
          value={rangeInput}
          onChange={(e) => handleRangeChange(e.target.value)}
          placeholder={`1-${inspectedMax}`}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
      </div>

      {/* Checkable Page / Section List */}
      <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
        {pages.map((page) => {
          const checked = selectedPages.includes(page.pageNumber);
          return (
            <button
              key={page.pageNumber}
              type="button"
              onClick={() => togglePage(page.pageNumber)}
              className={`w-full flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                checked
                  ? 'border-brand-500/45 dark:border-brand-400/35 bg-brand-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 opacity-75 hover:opacity-100'
              }`}
            >
              <span
                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                  checked
                    ? 'bg-brand-400 border-brand-500 text-slate-950'
                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                }`}
              >
                {checked && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100">
                    {unitLabel} {page.pageNumber}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {page.isScannedLikely
                      ? 'Scanned / Vision'
                      : `${page.charCount} chars`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                  {page.preview || '(Empty)'}
                </p>
              </div>
            </button>
          );
        })}

        {totalPages > inspectedMax && (
          <p className="text-[10px] text-slate-500 dark:text-slate-400 px-1 pt-1">
            Showing previews for the first {inspectedMax} pages. You can type higher page numbers (up to {totalPages}) in the range input above.
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={selectedPages.length === 0}
          onClick={() => onAnalyzeSelected(selectedPages)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-400 hover:bg-brand-500 disabled:opacity-45 text-slate-950 text-xs font-bold shadow-sm transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Analyze {selectedPages.length}{' '}
          {selectedPages.length === 1 ? unitLabel : `${unitLabel}s`}
        </button>
      </div>
    </div>
  );
};
