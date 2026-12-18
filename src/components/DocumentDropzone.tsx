import React, { useId, useRef, useState } from 'react';
import { AlertCircle, FileText, X } from 'lucide-react';
import { formatFileSize } from '../utils/formatFileSize';
import { IllosUploadArt } from './ui/IllosUploadArt';

export interface SelectedDocumentFile {
  file: File;
  kind: 'pdf' | 'docx';
}

interface RejectedDocumentFile {
  name: string;
  size: number;
  statusTag: string;
  reason: string;
}

interface DocumentDropzoneProps {
  onFileSelected: (selected: SelectedDocumentFile) => void;
  onClose?: () => void;
  disabled?: boolean;
}

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MAX_FILE_SIZE_MB = 30;

export const DocumentDropzone: React.FC<DocumentDropzoneProps> = ({
  onFileSelected,
  onClose,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const hintId = useId();
  const [isDragOver, setIsDragOver] = useState(false);
  const [rejectedFile, setRejectedFile] = useState<RejectedDocumentFile | null>(
    null,
  );

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();

    if (lowerName.endsWith('.doc')) {
      setRejectedFile({
        name: file.name,
        size: file.size,
        statusTag: 'Legacy .doc',
        reason:
          'Legacy .doc files cannot be read in-browser. Save as .docx or .pdf first.',
      });
      return;
    }

    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isDocx = file.type === DOCX_MIME || lowerName.endsWith('.docx');

    if (!isPdf && !isDocx) {
      setRejectedFile({
        name: file.name,
        size: file.size,
        statusTag: 'Unsupported',
        reason: 'Choose a valid .pdf or .docx Word document.',
      });
      return;
    }
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setRejectedFile({
        name: file.name,
        size: file.size,
        statusTag: 'Too large',
        reason: `${formatFileSize(file.size)} · limit is ${MAX_FILE_SIZE_MB} MB`,
      });
      return;
    }

    setRejectedFile(null);
    onFileSelected({ file, kind: isPdf ? 'pdf' : 'docx' });
  };

  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-soft space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
          <h3 className="text-xs font-medium text-[var(--text-secondary)]">
            Upload assignment PDF or Word (.docx)
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors duration-150 ease-craft"
            aria-label="Close document uploader"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-describedby={hintId}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          if (disabled) return;
          dragDepthRef.current += 1;
          setIsDragOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !isDragOver) setIsDragOver(true);
        }}
        onDragLeave={() => {
          dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
          if (dragDepthRef.current === 0) {
            setIsDragOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          dragDepthRef.current = 0;
          setIsDragOver(false);
          if (disabled) return;
          handleFile(e.dataTransfer.files[0]);
        }}
        className={`group flex flex-col items-center justify-center text-center rounded-xl border-2 border-dashed px-4 py-3.5 cursor-pointer transition-[border-color,background-color] duration-150 ease-craft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          isDragOver
            ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
            : 'border-[var(--border-strong)] hover:border-[var(--accent)] bg-[var(--bg-page)]'
        } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
      >
        <IllosUploadArt compact isDragOver={isDragOver} className="mb-1" />

        <p className="text-sm font-medium text-[var(--text-primary)]">
          {isDragOver ? (
            'Release to inspect pages'
          ) : (
            <>
              Drop PDF or Word file or{' '}
              <span className="text-[var(--accent-ink)] underline-offset-2 group-hover:underline">
                browse
              </span>
            </>
          )}
        </p>
        <p id={hintId} className="text-xs text-[var(--text-muted)] mt-1">
          .pdf or .docx · up to {MAX_FILE_SIZE_MB} MB · pick pages next
        </p>

        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {rejectedFile && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-[var(--negative-border)] bg-[var(--negative-tint)] p-2.5 pr-2"
        >
          <span className="w-9 h-9 shrink-0 rounded-lg border border-[var(--negative-border)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--negative)]">
            <FileText className="w-4 h-4" strokeWidth={1.5} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p
                className="truncate text-xs font-medium text-[var(--text-primary)]"
                title={rejectedFile.name}
              >
                {rejectedFile.name}
              </p>
              <span className="shrink-0 text-xs font-mono tabular text-[var(--negative)]">
                {rejectedFile.statusTag}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--negative)] leading-snug">
              {rejectedFile.reason}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span
              aria-hidden="true"
              className="w-5 h-5 rounded-full bg-[var(--negative)] text-white flex items-center justify-center"
            >
              <AlertCircle className="w-3 h-3" strokeWidth={2.5} />
            </span>
            <button
              type="button"
              onClick={() => setRejectedFile(null)}
              aria-label={`Dismiss ${rejectedFile.name}`}
              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors duration-150 ease-craft"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
