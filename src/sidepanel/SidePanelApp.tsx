import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Crop,
  FileText,
  FileUp,
  Moon,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
} from 'lucide-react';
import { AssignmentCard } from '../components/AssignmentCard';
import { AssignmentDetailView } from '../components/AssignmentDetailView';
import { BrandMark } from '../components/BrandMark';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PdfDropzone } from '../components/PdfDropzone';
import { SettingsModal } from '../components/SettingsModal';
import { useTheme } from '../hooks/useTheme';
import type {
  ActionResponse,
  ActiveTabInfo,
  Assignment,
  ExtensionMessage,
  PendingIngestion,
  UserSettings,
} from '../types';
import {
  analyzeAssignmentWithAI,
  breakDownSubtaskWithAI,
  isAbortError,
} from '../utils/aiClient';
import { getBrowser } from '../utils/browserApi';
import { sortAssignmentsByDeadline } from '../utils/dateUtils';
import { extractPdfContent, fetchPdfArrayBuffer } from '../utils/pdfParser';
import { groupSubtasksForDisplay } from '../utils/subtaskGrouping';
import {
  clearPendingIngestion,
  consumePendingIngestion,
  DEFAULT_SETTINGS,
  deleteAssignment,
  getAssignments,
  getSettings,
  saveSettings,
  STORAGE_KEYS,
  upsertAssignment,
} from '../utils/storage';

export const SidePanelApp: React.FC = () => {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showPdfDropzone, setShowPdfDropzone] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTabInfo | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStage, setAnalysisStage] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [breakingSubtaskId, setBreakingSubtaskId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const processedIdsRef = useRef<Set<string>>(new Set());
  const settingsRef = useRef<UserSettings>(settings);
  settingsRef.current = settings;
  const analysisAbortRef = useRef<AbortController | null>(null);
  const analysisRunIdRef = useRef(0);

  const beginAnalysisRun = useCallback(() => {
    analysisAbortRef.current?.abort();
    analysisRunIdRef.current += 1;
    const controller = new AbortController();
    analysisAbortRef.current = controller;
    return { runId: analysisRunIdRef.current, controller };
  }, []);

  const handleCancelAnalysis = useCallback(() => {
    analysisAbortRef.current?.abort();
    analysisAbortRef.current = null;
    analysisRunIdRef.current += 1;
    setIsAnalyzing(false);
    setAnalysisStage('');
    setPreviewImageUrl(null);
    setErrorMsg(null);
  }, []);

  useTheme(settings.theme);

  const sortedAssignments = useMemo(
    () => sortAssignmentsByDeadline(assignments),
    [assignments],
  );

  const selectedAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedId) ?? null,
    [assignments, selectedId],
  );

  const hasActiveApiKey = Boolean(settings.apiKeys[settings.provider]?.trim());

  const refreshActiveTabInfo = useCallback(async () => {
    try {
      const b = await getBrowser();
      if (!b) return;
      const response = (await b.runtime.sendMessage({
        type: 'GET_ACTIVE_TAB_INFO',
      } satisfies ExtensionMessage)) as ActionResponse<ActiveTabInfo>;
      if (response?.ok && response.data) {
        setActiveTab(response.data);
      }
    } catch {
      // Ignore outside extension context
    }
  }, []);

  const runAnalysisFromPdfBuffer = useCallback(
    async (
      buffer: ArrayBuffer,
      sourceLabel: string,
      existingRun?: { runId: number; controller: AbortController },
    ) => {
      const { runId, controller } = existingRun ?? beginAnalysisRun();
      setErrorMsg(null);
      setIsAnalyzing(true);
      setPreviewImageUrl(null);
      setAnalysisStage('Extracting text and structure from PDF...');

      try {
        const extracted = await extractPdfContent(buffer, {
          signal: controller.signal,
        });
        if (runId !== analysisRunIdRef.current) return;

        setAnalysisStage(
          extracted.usedOcrFallback
            ? `Rendered ${extracted.renderedPages.length} scanned page(s) — analyzing with AI...`
            : `Extracted ${extracted.pageCount} page(s) — breaking down tasks with AI...`,
        );

        const aiResult = await analyzeAssignmentWithAI(
          {
            text: extracted.text || undefined,
            images: extracted.renderedPages,
            sourceLabel,
          },
          settingsRef.current,
          controller.signal,
        );
        if (runId !== analysisRunIdRef.current) return;

        const nowIso = new Date().toISOString();
        const created: Assignment = {
          ...aiResult,
          id: crypto.randomUUID(),
          createdAt: nowIso,
          updatedAt: nowIso,
          sourceType: 'pdf',
          sourceLabel,
        };

        const nextList = await upsertAssignment(created);
        if (runId !== analysisRunIdRef.current) return;
        setAssignments(nextList);
        setSelectedId(created.id);
        setShowPdfDropzone(false);
      } catch (err) {
        if (isAbortError(err) || runId !== analysisRunIdRef.current) return;
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to parse and analyze PDF.',
        );
      } finally {
        if (runId === analysisRunIdRef.current) {
          analysisAbortRef.current = null;
          setIsAnalyzing(false);
          setAnalysisStage('');
        }
      }
    },
    [beginAnalysisRun],
  );

  const handlePendingIngestion = useCallback(
    async (ingestion: PendingIngestion) => {
      if (processedIdsRef.current.has(ingestion.id)) return;
      processedIdsRef.current.add(ingestion.id);
      await clearPendingIngestion();

      if (ingestion.kind === 'open-pdf-upload') {
        setSelectedId(null);
        setShowPdfDropzone(true);
        setErrorMsg(null);
        return;
      }

      if (ingestion.kind === 'pdf-tab') {
        const run = beginAnalysisRun();
        setErrorMsg(null);
        setIsAnalyzing(true);
        setAnalysisStage('Downloading active PDF tab...');
        try {
          const buffer = await fetchPdfArrayBuffer(
            ingestion.pdfUrl,
            run.controller.signal,
          );
          if (run.runId !== analysisRunIdRef.current) return;
          await runAnalysisFromPdfBuffer(
            buffer,
            ingestion.sourceTitle || ingestion.pdfUrl,
            run,
          );
        } catch (err) {
          if (isAbortError(err) || run.runId !== analysisRunIdRef.current) return;
          analysisAbortRef.current = null;
          setIsAnalyzing(false);
          setAnalysisStage('');
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to fetch active PDF tab.',
          );
        }
        return;
      }

      if (ingestion.kind === 'image') {
        const { runId, controller } = beginAnalysisRun();
        setErrorMsg(null);
        setShowPdfDropzone(false);
        setIsAnalyzing(true);
        setPreviewImageUrl(ingestion.imageDataUrl);
        setAnalysisStage('Extracting deadline & subtasks via multimodal AI...');

        try {
          const aiResult = await analyzeAssignmentWithAI(
            {
              images: [ingestion.imageDataUrl],
              sourceLabel: ingestion.sourceTitle || ingestion.sourceUrl,
            },
            settingsRef.current,
            controller.signal,
          );
          if (runId !== analysisRunIdRef.current) return;

          const nowIso = new Date().toISOString();
          const created: Assignment = {
            ...aiResult,
            id: crypto.randomUUID(),
            createdAt: nowIso,
            updatedAt: nowIso,
            sourceType: ingestion.sourceType,
            sourceLabel: ingestion.sourceTitle || ingestion.sourceUrl,
          };

          const nextList = await upsertAssignment(created);
          if (runId !== analysisRunIdRef.current) return;
          setAssignments(nextList);
          setSelectedId(created.id);
        } catch (err) {
          if (isAbortError(err) || runId !== analysisRunIdRef.current) return;
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'AI failed to analyze the captured image.',
          );
        } finally {
          if (runId === analysisRunIdRef.current) {
            analysisAbortRef.current = null;
            setIsAnalyzing(false);
            setAnalysisStage('');
            setPreviewImageUrl(null);
          }
        }
      }
    },
    [beginAnalysisRun, runAnalysisFromPdfBuffer],
  );

  useEffect(() => {
    let mounted = true;
    let detachListeners: (() => void) | null = null;

    const onMessage = (rawMessage: unknown) => {
      const message = rawMessage as ExtensionMessage;
      if (message?.type === 'PENDING_INGESTION_READY') {
        void handlePendingIngestion(message.ingestion);
      }
    };

    const onTabActivated = () => {
      void refreshActiveTabInfo();
    };
    const onTabUpdated = (
      _tabId: number,
      changeInfo: { url?: string; status?: string },
    ) => {
      if (changeInfo.url || changeInfo.status === 'complete') {
        void refreshActiveTabInfo();
      }
    };

    const onStorageChange = (
      changes: Record<string, { newValue?: unknown }>,
      area: string,
    ) => {
      if (area !== 'local') return;
      if (changes[STORAGE_KEYS.SETTINGS]?.newValue) {
        setSettings(changes[STORAGE_KEYS.SETTINGS].newValue as UserSettings);
      }
    };

    void (async () => {
      const [loadedAssignments, loadedSettings, b] = await Promise.all([
        getAssignments(),
        getSettings(),
        getBrowser(),
      ]);
      if (!mounted) return;
      setAssignments(loadedAssignments);
      setSettings(loadedSettings);
      settingsRef.current = loadedSettings;

      if (b) {
        b.runtime.onMessage.addListener(onMessage);
        b.tabs.onActivated.addListener(onTabActivated);
        b.tabs.onUpdated.addListener(onTabUpdated);
        b.storage.onChanged.addListener(onStorageChange);

        detachListeners = () => {
          b.runtime.onMessage.removeListener(onMessage);
          b.tabs.onActivated.removeListener(onTabActivated);
          b.tabs.onUpdated.removeListener(onTabUpdated);
          b.storage.onChanged.removeListener(onStorageChange);
        };
      }

      await refreshActiveTabInfo();
      const pending = await consumePendingIngestion();
      if (pending && mounted) {
        await handlePendingIngestion(pending);
      }
    })();

    return () => {
      mounted = false;
      detachListeners?.();
    };
  }, [handlePendingIngestion, refreshActiveTabInfo]);

  const handleCaptureTab = async () => {
    setErrorMsg(null);
    try {
      const b = await getBrowser();
      if (!b) return;
      const res = (await b.runtime.sendMessage({
        type: 'CAPTURE_VISIBLE_TAB',
      } satisfies ExtensionMessage)) as ActionResponse<PendingIngestion>;
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Could not capture the visible tab.');
      } else if (res.data) {
        await handlePendingIngestion(res.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tab capture failed.');
    }
  };

  const handleStartSnip = async () => {
    setErrorMsg(null);
    try {
      const b = await getBrowser();
      if (!b) return;
      const res = (await b.runtime.sendMessage({
        type: 'START_SNIP',
      } satisfies ExtensionMessage)) as ActionResponse;
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Could not launch region snipper on this page.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Snipper failed to start.');
    }
  };

  const handleParseActivePdf = async () => {
    if (!activeTab?.url) return;
    await handlePendingIngestion({
      id: crypto.randomUUID(),
      kind: 'pdf-tab',
      pdfUrl: activeTab.url,
      sourceTitle: activeTab.title,
      createdAt: Date.now(),
    });
  };

  const handleFileSelected = async (file: File) => {
    const buffer = await file.arrayBuffer();
    await runAnalysisFromPdfBuffer(buffer, file.name);
  };

  const handleUpdateAssignment = async (updated: Assignment) => {
    const nextList = await upsertAssignment(updated);
    setAssignments(nextList);
  };

  const handleDeleteAssignment = async (id: string) => {
    const nextList = await deleteAssignment(id);
    setAssignments(nextList);
    if (selectedId === id) {
      setSelectedId(null);
    }
  };

  const handleBreakdownSubtask = async (subtaskId: string) => {
    if (!selectedAssignment) return;
    const target = selectedAssignment.subtasks.find((s) => s.id === subtaskId);
    if (!target) return;

    const groups = groupSubtasksForDisplay(selectedAssignment.subtasks);
    const parentGroup = groups.find((g) =>
      g.items.some((item) => item.subtask.id === subtaskId),
    );
    const lockedTone: 0 | 1 = target.colorTone ?? parentGroup?.tone ?? 0;
    const lockedGroupId = target.groupId ?? target.id;
    const lockedGroupTitle = target.groupTitle ?? target.title;

    setErrorMsg(null);
    setBreakingSubtaskId(subtaskId);
    try {
      const children = await breakDownSubtaskWithAI(
        selectedAssignment.assignmentTitle,
        selectedAssignment.summary,
        target,
        settings,
      );

      const groupedChildren = children.map((child) => ({
        ...child,
        groupId: lockedGroupId,
        groupTitle: lockedGroupTitle,
        colorTone: lockedTone,
      }));

      const idx = selectedAssignment.subtasks.findIndex((s) => s.id === subtaskId);
      const nextSubtasks = [...selectedAssignment.subtasks];
      nextSubtasks.splice(idx, 1, ...groupedChildren);

      const rawTotal = nextSubtasks.reduce((sum, s) => sum + s.estimatedMinutes, 0);
      const updated: Assignment = {
        ...selectedAssignment,
        subtasks: nextSubtasks,
        totalEstimatedMinutes: rawTotal,
        updatedAt: new Date().toISOString(),
      };
      await handleUpdateAssignment(updated);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to break down subtask.',
      );
    } finally {
      setBreakingSubtaskId(null);
    }
  };

  const handleSaveSettings = async (next: UserSettings) => {
    setSettings(next);
    settingsRef.current = next;
    await saveSettings(next);
  };

  const toggleQuickTheme = async () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    await handleSaveSettings({ ...settings, theme: nextTheme });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="flex items-center gap-2 text-left"
          >
            <BrandMark className="w-7 h-7 shrink-0" />
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-none">
                Assignable
              </h1>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                AI Assignment Breakdown
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void toggleQuickTheme()}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle color theme"
              title="Toggle light/dark mode"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="relative p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Open settings"
              title="Settings"
            >
              <SettingsIcon className="w-4 h-4" />
              {!hasActiveApiKey && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
          </div>
        </div>

        {/* Capture Action Strip */}
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={isAnalyzing || activeTab?.isRestricted}
            onClick={() => void handleStartSnip()}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-brand-400 hover:bg-brand-500 disabled:opacity-50 text-slate-950 text-xs font-bold shadow-sm transition-colors"
            title={
              activeTab?.isRestricted
                ? 'Snipping unavailable on browser internal pages'
                : 'Select a region on the page'
            }
          >
            <Crop className="w-3.5 h-3.5" />
            Snip Area
          </button>

          <button
            type="button"
            disabled={isAnalyzing || activeTab?.isRestricted}
            onClick={() => void handleCaptureTab()}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:border-brand-500 dark:hover:border-brand-400 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors"
            title="Capture visible browser viewport"
          >
            <Camera className="w-3.5 h-3.5" />
            Capture Tab
          </button>

          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => {
              setSelectedId(null);
              setShowPdfDropzone((v) => !v);
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
              showPdfDropzone
                ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/35 text-brand-800 dark:text-brand-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:border-brand-500 dark:hover:border-brand-400 text-slate-700 dark:text-slate-200'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 space-y-4 overflow-y-auto">
        {/* Missing API Key Banner */}
        {!hasActiveApiKey && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/40 p-3 flex items-start justify-between gap-3">
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
              <p className="font-semibold">API key required</p>
              <p className="text-[11px] opacity-85">
                Add your Gemini or OpenAI API key to start breaking down assignments.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold transition-colors"
            >
              Add Key
            </button>
          </div>
        )}

        {/* Active PDF Tab Detection Banner */}
        {activeTab?.isPdf && !isAnalyzing && (
          <div className="rounded-xl border border-brand-300 dark:border-brand-400/35 bg-brand-50 dark:bg-brand-900/35 p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-950 dark:text-brand-100">
                  PDF open in active tab
                </p>
                <p className="text-[11px] text-brand-800 dark:text-brand-300 truncate">
                  {activeTab.title}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleParseActivePdf()}
              className="shrink-0 px-3 py-1.5 rounded-lg bg-brand-400 hover:bg-brand-500 text-slate-950 text-[11px] font-bold shadow-sm transition-colors"
            >
              Parse Current PDF
            </button>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 p-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <p className="font-medium leading-relaxed">{errorMsg}</p>
              {errorMsg.toLowerCase().includes('api key') && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="text-[11px] font-semibold underline hover:no-underline"
                >
                  Open Settings
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-[11px] opacity-70 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {isAnalyzing && (
          <LoadingSkeleton
            stageLabel={analysisStage}
            previewImageUrl={previewImageUrl}
            onCancel={handleCancelAnalysis}
          />
        )}

        {/* PDF Dropzone */}
        {showPdfDropzone && !isAnalyzing && (
          <PdfDropzone
            onFileSelected={(file) => void handleFileSelected(file)}
            onClose={() => setShowPdfDropzone(false)}
          />
        )}

        {/* Workspace View: Detail vs Dashboard */}
        {selectedAssignment ? (
          <AssignmentDetailView
            assignment={selectedAssignment}
            bufferMultiplier={settings.bufferMultiplier}
            breakingSubtaskId={breakingSubtaskId}
            onBack={() => setSelectedId(null)}
            onUpdate={(updated) => void handleUpdateAssignment(updated)}
            onBreakdownSubtask={handleBreakdownSubtask}
          />
        ) : (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Assignments ({sortedAssignments.length})
              </h2>
              {settings.bufferMultiplier !== 1 && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {settings.bufferMultiplier}x study buffer
                </span>
              )}
            </div>

            {sortedAssignments.length === 0 && !isAnalyzing && !showPdfDropzone ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 p-6 text-center space-y-3">
                <div className="mx-auto w-11 h-11 rounded-2xl bg-brand-100 dark:bg-brand-900/40 flex items-center justify-center text-brand-700 dark:text-brand-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Turn any prompt into an action plan
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
                    Snip an assignment from Canvas, Blackboard, or Notion, capture the visible page, or drop a syllabus PDF.
                  </p>
                </div>
                <div className="pt-1 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={activeTab?.isRestricted}
                    onClick={() => void handleStartSnip()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-400 hover:bg-brand-500 disabled:opacity-50 text-slate-950 text-xs font-bold"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    Snip Prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPdfDropzone(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    Upload PDF
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {sortedAssignments.map((assignment) => (
                  <AssignmentCard
                    key={assignment.id}
                    assignment={assignment}
                    bufferMultiplier={settings.bufferMultiplier}
                    onSelect={(id) => setSelectedId(id)}
                    onDelete={(id) => void handleDeleteAssignment(id)}
                  />
                ))}
              </div>
            )}

            {sortedAssignments.length > 0 && (
              <div className="flex items-center justify-center gap-1.5 pt-2 text-[11px] text-slate-400 dark:text-slate-500">
                <CheckCircle2 className="w-3 h-3" />
                Sorted by nearest deadline
              </div>
            )}
          </section>
        )}
      </main>

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
};
