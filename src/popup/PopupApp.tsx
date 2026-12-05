import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Crop,
  FileText,
  FileUp,
  Layers,
  PanelRightOpen,
  Clock,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useTheme } from '../hooks/useTheme';
import type {
  ActionResponse,
  ActiveTabInfo,
  Assignment,
  ExtensionMessage,
  UserSettings,
} from '../types';
import { getBrowser, openExtensionPanel } from '../utils/browserApi';
import { getDeadlineBadge, sortAssignmentsByDeadline } from '../utils/dateUtils';
import {
  DEFAULT_SETTINGS,
  getAssignments,
  getMultiCaptureMode,
  getQueuedShots,
  getSettings,
  setMultiCaptureMode,
} from '../utils/storage';

export const PopupApp: React.FC = () => {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTabInfo | null>(null);
  const [windowId, setWindowId] = useState<number | undefined>(undefined);
  const [multiCapture, setMultiCapture] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useTheme(settings.theme);

  useEffect(() => {
    void (async () => {
      const [loadedSettings, loadedAssignments, multiMode, shots] =
        await Promise.all([
          getSettings(),
          getAssignments(),
          getMultiCaptureMode(),
          getQueuedShots(),
        ]);
      setSettings(loadedSettings);
      setAssignments(loadedAssignments);
      setMultiCapture(multiMode);
      setQueuedCount(shots.length);

      try {
        const b = await getBrowser();
        if (!b) return;
        const win = await b.windows.getCurrent();
        setWindowId(win.id);
        const res = (await b.runtime.sendMessage({
          type: 'GET_ACTIVE_TAB_INFO',
        } satisfies ExtensionMessage)) as ActionResponse<ActiveTabInfo>;
        if (res?.ok && res.data) {
          setActiveTab(res.data);
        }
      } catch {
        // Ignore outside extension context
      }
    })();
  }, []);

  const openPanelSync = () => {
    void openExtensionPanel(windowId);
  };

  const handleSnipArea = async () => {
    setErrorMsg(null);
    openPanelSync();
    try {
      const b = await getBrowser();
      if (!b) return;
      const res = (await b.runtime.sendMessage({
        type: 'START_SNIP',
        tabId: activeTab?.tabId,
      } satisfies ExtensionMessage)) as ActionResponse;
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Could not start area snipper.');
        return;
      }
      window.close();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start snipping.');
    }
  };

  const handleFullPageCapture = async () => {
    setErrorMsg(null);
    openPanelSync();
    try {
      const b = await getBrowser();
      if (!b) return;
      const res = (await b.runtime.sendMessage({
        type: 'CAPTURE_VISIBLE_TAB',
        tabId: activeTab?.tabId,
        windowId,
      } satisfies ExtensionMessage)) as ActionResponse;
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Failed to capture visible tab.');
        return;
      }
      window.close();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Screen capture failed.');
    }
  };

  const handleUploadPdf = async () => {
    setErrorMsg(null);
    openPanelSync();
    const b = await getBrowser();
    if (b) {
      await b.runtime.sendMessage({
        type: 'REQUEST_PDF_UPLOAD',
      } satisfies ExtensionMessage);
    }
    window.close();
  };

  const handleParseActivePdf = async () => {
    if (!activeTab?.url) return;
    setErrorMsg(null);
    openPanelSync();
    const b = await getBrowser();
    if (b) {
      await b.runtime.sendMessage({
        type: 'PARSE_ACTIVE_PDF',
        pdfUrl: activeTab.url,
        title: activeTab.title,
      } satisfies ExtensionMessage);
    }
    window.close();
  };

  const handleOpenSidePanel = () => {
    openPanelSync();
    window.close();
  };

  const handleToggleMultiCapture = async () => {
    const next = !multiCapture;
    setMultiCapture(next);
    await setMultiCaptureMode(next);
  };

  const nextDue = sortAssignmentsByDeadline(assignments)[0] ?? null;

  return (
    <div className="w-[340px] bg-[var(--bg-page)] text-[var(--text-primary)] p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <BrandMark className="w-7 h-7 shrink-0" />
          <div>
            <h1 className="text-sm font-semibold leading-none text-[var(--text-primary)]">
              Assignable
            </h1>
            <p className="text-xs tabular text-[var(--text-muted)] mt-1">
              {assignments.length} active{' '}
              {assignments.length === 1 ? 'assignment' : 'assignments'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenSidePanel}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] active:scale-[0.98] transition-colors duration-150 ease-craft"
        >
          <PanelRightOpen className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
          Side Panel
        </button>
      </div>

      {/* Active PDF Tab Banner */}
      {activeTab?.isPdf && (
        <button
          type="button"
          onClick={() => void handleParseActivePdf()}
          className="w-full flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-tint)] px-3 py-2.5 text-left hover:bg-[var(--bg-raised)] active:scale-[0.99] transition-colors duration-150 ease-craft"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--text-primary)]">
                Parse active PDF
              </div>
              <div className="text-xs text-[var(--text-secondary)] truncate">
                {activeTab.title}
              </div>
            </div>
          </div>
          <span className="shrink-0 px-2 py-0.5 rounded-md bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium">
            Open
          </span>
        </button>
      )}

      {/* Restricted Tab Warning */}
      {activeTab?.isRestricted && (
        <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-tint)] px-3 py-2.5 flex items-start gap-2 text-xs text-[var(--warning)]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span className="leading-snug">
            This browser restricts screen capture on system pages. Switch to an assignment tab or upload a PDF.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[var(--negative-border)] bg-[var(--negative-tint)] px-3 py-2 text-xs text-[var(--negative)]">
          {errorMsg}
        </div>
      )}

      {/* Multi-Shot Toggle Bar */}
      <button
        type="button"
        onClick={() => void handleToggleMultiCapture()}
        className={`w-full rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors duration-150 ease-craft ${
          multiCapture || queuedCount > 0
            ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Layers className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.5} />
          <div className="min-w-0">
            <div className="text-xs font-medium text-[var(--text-primary)]">
              Multi-Page Capture Stitcher
            </div>
            <div className="text-xs text-[var(--text-muted)] truncate">
              {queuedCount > 0
                ? `${queuedCount} shot${queuedCount === 1 ? '' : 's'} queued in panel`
                : multiCapture
                  ? 'On — snips & captures queue before analysis'
                  : 'Off — capture 2–3+ shots before stitching'}
            </div>
          </div>
        </div>
        <span
          className={`shrink-0 px-2 py-0.5 rounded-md font-mono tabular text-xs font-medium ${
            multiCapture || queuedCount > 0
              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
              : 'bg-[var(--bg-raised)] text-[var(--text-muted)]'
          }`}
        >
          {multiCapture || queuedCount > 0 ? 'On' : 'Off'}
        </span>
      </button>

      {/* Primary Quick Triggers */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={activeTab?.isRestricted}
          onClick={() => void handleSnipArea()}
          className="flex flex-col items-start gap-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-[var(--accent-fg)] p-3 text-left shadow-soft active:scale-[0.98] transition-colors duration-150 ease-craft"
        >
          <Crop className="w-4 h-4" strokeWidth={1.5} />
          <div>
            <div className="text-xs font-medium">Snip Area</div>
            <div className="text-xs opacity-85">Drag to select</div>
          </div>
        </button>

        <button
          type="button"
          disabled={activeTab?.isRestricted}
          onClick={() => void handleFullPageCapture()}
          className="flex flex-col items-start gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] disabled:opacity-45 p-3 text-left shadow-soft active:scale-[0.98] transition-colors duration-150 ease-craft"
        >
          <Camera className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
          <div>
            <div className="text-xs font-medium text-[var(--text-primary)]">
              Full Page Capture
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Visible viewport
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => void handleUploadPdf()}
          className="flex flex-col items-start gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] p-3 text-left shadow-soft active:scale-[0.98] transition-colors duration-150 ease-craft"
        >
          <FileUp className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
          <div>
            <div className="text-xs font-medium text-[var(--text-primary)]">
              Upload PDF / Word
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Select pages
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={handleOpenSidePanel}
          className="flex flex-col items-start gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] p-3 text-left shadow-soft active:scale-[0.98] transition-colors duration-150 ease-craft"
        >
          <PanelRightOpen className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
          <div>
            <div className="text-xs font-medium text-[var(--text-primary)]">
              Open Side Panel
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              View checklists
            </div>
          </div>
        </button>
      </div>

      {/* Next Up Preview */}
      {nextDue && (
        <button
          type="button"
          onClick={handleOpenSidePanel}
          className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors duration-150 ease-craft"
        >
          <div className="min-w-0">
            <div className="text-xs text-[var(--text-muted)]">
              Next due
            </div>
            <div className="text-xs font-medium truncate text-[var(--text-primary)] mt-0.5">
              {nextDue.assignmentTitle}
            </div>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1.5 text-xs font-mono tabular text-[var(--accent-ink)]">
            <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
            {getDeadlineBadge(nextDue.deadline.isoDate).label}
          </span>
        </button>
      )}
    </div>
  );
};
