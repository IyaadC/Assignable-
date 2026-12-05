import React, { useRef, useState } from 'react';
import { FileText, FileUp, X } from 'lucide-react';

export interface SelectedDocumentFile {
  file: File;
  kind: 'pdf' | 'docx';
}

interface DocumentDropzoneProps {
  onFileSelected: (selected: SelectedDocumentFile) => void;
  onClose?: () => void;
  disabled?: boolean;
}

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const DocumentDropzone: React.FC<DocumentDropzoneProps> = ({
  onFileSelected,
  onClose,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();

    if (lowerName.endsWith('.doc')) {
      setLocalError(
        'Legacy .doc files cannot be read in-browser. Save or export as .docx or .pdf first.',
      );
      return;
    }

    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isDocx = file.type === DOCX_MIME || lowerName.endsWith('.docx');

    if (!isPdf && !isDocx) {
      setLocalError('Choose a valid .pdf or .docx Word document.');
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setLocalError(
        'File exceeds the 30 MB limit. Use a smaller file or select specific pages.',
      );
      return;
    }

    setLocalError(null);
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
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (disabled) return;
          handleFile(e.dataTransfer.files[0]);
        }}
        className={`flex flex-col items-center justify-center text-center rounded-lg border-2 border-dashed px-4 py-6 cursor-pointer transition-colors duration-150 ease-craft ${
          isDragOver
            ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
            : 'border-[var(--border-strong)] hover:border-[var(--accent)] bg-[var(--bg-page)]'
        } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
      >
        <div className="w-10 h-10 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-raised)] flex items-center justify-center text-[var(--text-secondary)] mb-2">
          <FileUp className="w-4 h-4" strokeWidth={1.5} />
        </div>
        <p className="text-sm font-medium text-[var(--text-primary)]">
          Drop PDF or Word (.docx) file here
        </p>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          Click to browse · choose specific pages next
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {localError && (
        <p className="text-xs text-[var(--negative)] font-medium">
          {localError}
        </p>
      )}
    </div>
  );
};
