import React, { useRef, useState } from 'react';
import { FileUp, FileText, X } from 'lucide-react';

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
        'Legacy binary .doc files are not supported in-browser. Please save or export as .docx or .pdf.',
      );
      return;
    }

    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isDocx = file.type === DOCX_MIME || lowerName.endsWith('.docx');

    if (!isPdf && !isDocx) {
      setLocalError('Please choose a valid .pdf or .docx Word document.');
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setLocalError(
        'File exceeds 30 MB limit. Try a smaller file or select specific pages.',
      );
      return;
    }

    setLocalError(null);
    onFileSelected({ file, kind: isPdf ? 'pdf' : 'docx' });
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-soft space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Upload Assignment PDF or Word (.docx)
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close document uploader"
          >
            <X className="w-3.5 h-3.5" />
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
        className={`flex flex-col items-center justify-center text-center rounded-xl border-2 border-dashed px-4 py-6 cursor-pointer transition-colors ${
          isDragOver
            ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/30'
            : 'border-slate-200 dark:border-slate-700 hover:border-brand-500 dark:hover:border-brand-400/70 bg-slate-50/60 dark:bg-slate-950/50'
        } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
      >
        <div className="w-10 h-10 rounded-full bg-brand-100 dark:bg-brand-900/40 flex items-center justify-center text-brand-700 dark:text-brand-400 mb-2">
          <FileUp className="w-5 h-5" />
        </div>
        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
          Drop assignment PDF or Word (.docx) here
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          or click to browse · pick specific pages or sections next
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
        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
          {localError}
        </p>
      )}
    </div>
  );
};
