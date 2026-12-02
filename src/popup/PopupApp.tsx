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
    <div className="w-[340px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandMark className="w-7 h-7" />
          <div>
            <h1 className="text-sm font-bold leading-none">Assignable</h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {assignments.length} active{' '}
              {assignments.length === 1 ? 'assignment' : 'assignments'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenSidePanel}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-500 dark:hover:border-brand-400 text-xs font-medium transition-colors"
        >
          <PanelRightOpen className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" />
          Side Panel
        </button>
      </div>

      {/* Active PDF Tab Banner */}
      {activeTab?.isPdf && (
        <button
          type="button"
          onClick={() => void handleParseActivePdf()}
          className="w-full flex items-center justify-between gap-2 rounded-xl border border-brand-300 dark:border-brand-400/40 bg-brand-50 dark:bg-brand-900/35 px-3 py-2.5 text-left hover:bg-brand-100/80 dark:hover:bg-brand-900/55 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-950 dark:text-brand-100">
                Parse Current PDF
              </div>
              <div className="text-[10px] text-brand-800 dark:text-brand-300 truncate">
                {activeTab.title}
              </div>
            </div>
          </div>
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
            Run
          </span>
        </button>
      )}

      {/* Restricted Tab Warning */}
      {activeTab?.isRestricted && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/80 dark:bg-amber-950/40 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-800 dark:text-amber-200">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
          <span>
            This browser restricts screen capture on system pages. Switch to an assignment tab or upload a PDF.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Multi-Shot Toggle Bar */}
      <button
        type="button"
        onClick={() => void handleToggleMultiCapture()}
        className={`w-full rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
          multiCapture || queuedCount > 0
            ? 'border-brand-500 bg-brand-50/90 dark:bg-brand-900/35 text-brand-900 dark:text-brand-200'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-brand-400'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold">
              Multi-Page Capture Stitcher
            </div>
            <div className="text-[10px] opacity-75 truncate">
              {queuedCount > 0
                ? `${queuedCount} shot${queuedCount === 1 ? '' : 's'} queued in Side Panel`
                : multiCapture
                  ? 'On — snips & captures queue before AI analysis'
                  : 'Off — snap 2–3+ shots before stitching'}
            </div>
          </div>
        </div>
        <span
          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
            multiCapture || queuedCount > 0
              ? 'bg-brand-400 text-slate-950'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
          }`}
        >
          {multiCapture || queuedCount > 0 ? 'ON' : 'OFF'}
        </span>
      </button>

      {/* Primary Quick Triggers */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={activeTab?.isRestricted}
          onClick={() => void handleSnipArea()}
          className="flex flex-col items-start gap-1.5 rounded-xl bg-brand-400 hover:bg-brand-500 disabled:opacity-45 text-slate-950 p-3 text-left shadow-sm transition-colors"
        >
          <Crop className="w-4 h-4" />
          <div>
            <div className="text-xs font-bold">Snip Area</div>
            <div className="text-[10px] text-slate-800 font-medium">Drag to select</div>
          </div>
        </button>

        <button
          type="button"
          disabled={activeTab?.isRestricted}
          onClick={() => void handleFullPageCapture()}
          className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-500 dark:hover:border-brand-400 disabled:opacity-45 p-3 text-left shadow-soft transition-colors"
        >
          <Camera className="w-4 h-4 text-brand-700 dark:text-brand-400" />
          <div>
            <div className="text-xs font-semibold">Full Page Capture</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              Visible viewport
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => void handleUploadPdf()}
          className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-500 dark:hover:border-brand-400 p-3 text-left shadow-soft transition-colors"
        >
          <FileUp className="w-4 h-4 text-brand-700 dark:text-brand-400" />
          <div>
            <div className="text-xs font-semibold">Upload PDF / Word</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              Select pages (.pdf/.docx)
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={handleOpenSidePanel}
          className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-500 dark:hover:border-brand-400 p-3 text-left shadow-soft transition-colors"
        >
          <PanelRightOpen className="w-4 h-4 text-brand-700 dark:text-brand-400" />
          <div>
            <div className="text-xs font-semibold">Open Side Panel</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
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
          className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:border-brand-500 dark:hover:border-brand-400 transition-colors"
        >
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Next Due
            </div>
            <div className="text-xs font-semibold truncate text-slate-800 dark:text-slate-200">
              {nextDue.assignmentTitle}
            </div>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold text-brand-700 dark:text-brand-400">
            <Clock className="w-3 h-3" />
            {getDeadlineBadge(nextDue.deadline.isoDate).label}
          </span>
        </button>
      )}
    </div>
  );
};
