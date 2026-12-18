import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, FileText, X } from 'lucide-react';
import type { InspectedPage } from '../types';
import { formatFileSize } from '../utils/formatFileSize';
import {
  formatPageSelectionRange,
  parsePageSelectionInput,
} from '../utils/pageSelection';

interface DocumentSelectorCardProps {
  fileName: string;
  fileSize?: number;
  docType: 'pdf' | 'docx';
  totalPages: number;
  pages: InspectedPage[];
  onAnalyzeSelected: (selectedPages: number[]) => void;
  onCancel: () => void;
}

export const DocumentSelectorCard: React.FC<DocumentSelectorCardProps> = ({
  fileName,
  fileSize,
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
    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-soft space-y-3">
      {/* File Status Header */}
      <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)] p-2.5">
        <div className="min-w-0 flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              docType === 'pdf'
                ? 'border-[var(--negative-border)] bg-[var(--negative-tint)] text-[var(--negative)]'
                : 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-ink)]'
            }`}
          >
            <FileText className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="min-w-0">
            <p
              className="text-xs font-medium text-[var(--text-primary)] truncate"
              title={fileName}
            >
              {fileName}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5 text-xs font-mono tabular text-[var(--text-muted)]">
              <span className="px-1.5 py-px rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
                {docType === 'pdf' ? 'PDF' : 'DOCX'}
              </span>
              <span>
                {totalPages} {totalPages === 1 ? unitLabel.toLowerCase() : `${unitLabel.toLowerCase()}s`}
              </span>
              {typeof fileSize === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatFileSize(fileSize)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            aria-label="Document ready"
            className="w-5 h-5 rounded-full bg-[var(--positive)] text-white inline-flex items-center justify-center"
          >
            <Check className="w-3 h-3" strokeWidth={2.75} />
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors duration-150 ease-craft"
            aria-label="Cancel document selection"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Range Input + Quick Controls */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="page-range-input"
            className="text-xs font-medium text-[var(--text-secondary)]"
          >
            Select {unitLabel.toLowerCase()}s (e.g. 1-3, 5)
          </label>
          <div className="flex items-center gap-3 text-xs font-medium">
            <button
              type="button"
              onClick={() => updateSelected(pages.map((p) => p.pageNumber))}
              className="text-[var(--accent-ink)] hover:underline"
            >
              All
            </button>
            <button
              type="button"
              onClick={() => updateSelected([])}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline"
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
          className="w-full h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs font-mono tabular text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        />
      </div>

      {/* Checkable Page / Section List */}
      <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
        {pages.map((page) => {
          const checked = selectedPages.includes(page.pageNumber);
          return (
            <button
              key={page.pageNumber}
              type="button"
              onClick={() => togglePage(page.pageNumber)}
              className={`w-full flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors duration-150 ease-craft ${
                checked
                  ? 'border-[var(--accent-border)] bg-[var(--accent-tint)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-page)] opacity-75 hover:opacity-100'
              }`}
            >
              <span
                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                  checked
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                }`}
              >
                {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium tabular text-[var(--text-primary)]">
                    {unitLabel} {page.pageNumber}
                  </span>
                  <span className="text-xs font-mono tabular text-[var(--text-muted)]">
                    {page.isScannedLikely
                      ? 'Scanned / image'
                      : `${page.charCount} chars`}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] line-clamp-2 mt-0.5 leading-snug">
                  {page.preview || '(Empty)'}
                </p>
              </div>
            </button>
          );
        })}

        {totalPages > inspectedMax && (
          <p className="text-xs text-[var(--text-muted)] px-1 pt-1">
            Showing previews for the first {inspectedMax} pages. Type higher page numbers (up to {totalPages}) above.
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={onCancel}
          className="h-8 px-3 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={selectedPages.length === 0}
          onClick={() => onAnalyzeSelected(selectedPages)}
          className="btn-primary inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg disabled:opacity-45 text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
        >
          Analyze {selectedPages.length}{' '}
          {selectedPages.length === 1 ? unitLabel.toLowerCase() : `${unitLabel.toLowerCase()}s`}
          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
};
