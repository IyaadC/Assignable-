import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Crop,
  FileText,
  FileUp,
  Layers,
  Moon,
  Pause,
  Play,
  Settings as SettingsIcon,
  Sun,
  Timer,
} from 'lucide-react';
import { AssignmentCard } from '../components/AssignmentCard';
import { AssignmentDetailView } from '../components/AssignmentDetailView';
import { BrandMark } from '../components/BrandMark';
import {
  DocumentDropzone,
  type SelectedDocumentFile,
} from '../components/DocumentDropzone';
import { DocumentSelectorCard } from '../components/DocumentSelectorCard';
import {
  LoadingSkeleton,
  type ActiveFileInfo,
} from '../components/LoadingSkeleton';
import { MultiCaptureTray } from '../components/MultiCaptureTray';
import { SettingsModal } from '../components/SettingsModal';
import { IllosUploadArt } from '../components/ui/IllosUploadArt';
import { useTheme } from '../hooks/useTheme';
import type {
  ActionResponse,
  ActiveTabInfo,
  ActiveTimerState,
  Assignment,
  ExtensionMessage,
  InspectedPage,
  PendingIngestion,
  QueuedShot,
  Subtask,
  TimerMode,
  UserSettings,
} from '../types';
import {
  analyzeAssignmentWithAI,
  breakDownIntoMicroStepsWithAI,
  breakDownSubtaskWithAI,
  isAbortError,
} from '../utils/aiClient';
import { getBrowser } from '../utils/browserApi';
import {
  inspectBuiltInAiCapability,
  type BuiltInAiCapability,
} from '../utils/builtInAi';
import { sortAssignmentsByDeadline } from '../utils/dateUtils';
import {
  extractDocxSelectedSections,
  inspectDocxDocument,
  type InspectedDocxResult,
} from '../utils/docxParser';
import { stitchImagesVertically } from '../utils/imageStitcher';
import {
  createMicroStep,
  generateFallbackMicroSteps,
} from '../utils/microSteps';
import {
  extractPdfSelectedPages,
  fetchPdfArrayBuffer,
  inspectPdfDocument,
} from '../utils/pdfParser';
import { groupSubtasksForDisplay } from '../utils/subtaskGrouping';
import {
  addMinutesToTimerState,
  computeTimerSnapshot,
  createTimerState,
  formatTimerClock,
  pauseTimerState,
  playGentleTimerChime,
  resetTimerState,
  resumeTimerState,
  setRemainingMinutesOnTimerState,
} from '../utils/timerUtils';
import {
  applyBufferMinutes,
  clearActiveTimer,
  clearPendingIngestion,
  clearQueuedShots,
  consumePendingIngestion,
  DEFAULT_SETTINGS,
  deleteAssignment,
  getActiveTimer,
  getAssignments,
  getFocusModeByAssignment,
  getMultiCaptureMode,
  getQueuedShots,
  getSettings,
  saveActiveTimer,
  saveQueuedShots,
  saveSettings,
  setAssignmentFocusMode,
  setMultiCaptureMode,
  STORAGE_KEYS,
  upsertAssignment,
} from '../utils/storage';

type StagedDocument =
  | {
      kind: 'pdf';
      fileName: string;
      fileSize?: number;
      buffer: ArrayBuffer;
      pageCount: number;
      pages: InspectedPage[];
    }
  | {
      kind: 'docx';
      fileName: string;
      fileSize?: number;
      inspected: InspectedDocxResult;
    };

export const SidePanelApp: React.FC = () => {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showDocDropzone, setShowDocDropzone] = useState(false);
  const [stagedDoc, setStagedDoc] = useState<StagedDocument | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTabInfo | null>(null);

  const [multiCaptureMode, setMultiCaptureModeState] = useState(true);
  const [queuedShots, setQueuedShots] = useState<QueuedShot[]>([]);
  const [focusModeByAssignment, setFocusModeByAssignment] = useState<
    Record<string, boolean>
  >({});

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStage, setAnalysisStage] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [analyzingFile, setAnalyzingFile] = useState<ActiveFileInfo | null>(null);
  const [breakingSubtaskId, setBreakingSubtaskId] = useState<string | null>(null);
  const [generatingMicroForId, setGeneratingMicroForId] = useState<string | null>(null);
  const [microStepErrorById, setMicroStepErrorById] = useState<
    Record<string, string | null>
  >({});
  const [activeTimer, setActiveTimer] = useState<ActiveTimerState | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [builtInCap, setBuiltInCap] = useState<BuiltInAiCapability | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const processedIdsRef = useRef<Set<string>>(new Set());
  const settingsRef = useRef<UserSettings>(settings);
  settingsRef.current = settings;
  const assignmentsRef = useRef<Assignment[]>(assignments);
  assignmentsRef.current = assignments;
  const activeTimerRef = useRef<ActiveTimerState | null>(activeTimer);
  activeTimerRef.current = activeTimer;
  const analysisAbortRef = useRef<AbortController | null>(null);
  const analysisRunIdRef = useRef(0);

  const beginAnalysisRun = useCallback(() => {
    analysisAbortRef.current?.abort();
    analysisRunIdRef.current += 1;
    const controller = new AbortController();
    analysisAbortRef.current = controller;
    setAnalyzingFile(null);
    return { runId: analysisRunIdRef.current, controller };
  }, []);

  const handleCancelAnalysis = useCallback(() => {
    analysisAbortRef.current?.abort();
    analysisAbortRef.current = null;
    analysisRunIdRef.current += 1;
    setIsAnalyzing(false);
    setAnalysisStage('');
    setPreviewImageUrl(null);
    setAnalyzingFile(null);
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

  const cloudProvider = settings.provider === 'builtin' ? 'gemini' : settings.provider;
  const hasCloudApiKey = Boolean(settings.apiKeys[cloudProvider]?.trim());
  const isBuiltInReady =
    builtInCap?.availability === 'available' &&
    (settings.preferBuiltInAi || settings.provider === 'builtin');
  const hasReadyAi = isBuiltInReady || (settings.provider !== 'builtin' && hasCloudApiKey);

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

  const stagePdfBufferForSelection = useCallback(
    async (
      buffer: ArrayBuffer,
      fileName: string,
      existingRun?: { runId: number; controller: AbortController },
    ) => {
      const { runId, controller } = existingRun ?? beginAnalysisRun();
      setErrorMsg(null);
      setIsAnalyzing(true);
      setPreviewImageUrl(null);
      setAnalyzingFile({
        fileName,
        kind: 'pdf',
        fileSize: buffer.byteLength,
      });
      setAnalysisStage('Inspecting PDF pages...');

      try {
        const inspected = await inspectPdfDocument(buffer, {
          signal: controller.signal,
        });
        if (runId !== analysisRunIdRef.current) return;

        setSelectedId(null);
        setShowDocDropzone(false);
        setStagedDoc({
          kind: 'pdf',
          fileName,
          fileSize: buffer.byteLength,
          buffer,
          pageCount: inspected.pageCount,
          pages: inspected.pages,
        });
      } catch (err) {
        if (isAbortError(err) || runId !== analysisRunIdRef.current) return;
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to inspect PDF document.',
        );
      } finally {
        if (runId === analysisRunIdRef.current) {
          analysisAbortRef.current = null;
          setIsAnalyzing(false);
          setAnalysisStage('');
          setAnalyzingFile(null);
        }
      }
    },
    [beginAnalysisRun],
  );

  const stageDocxBufferForSelection = useCallback(
    async (buffer: ArrayBuffer, fileName: string) => {
      const { runId, controller } = beginAnalysisRun();
      setErrorMsg(null);
      setIsAnalyzing(true);
      setPreviewImageUrl(null);
      setAnalyzingFile({
        fileName,
        kind: 'docx',
        fileSize: buffer.byteLength,
      });
      setAnalysisStage('Inspecting Word document sections...');

      try {
        const inspected = await inspectDocxDocument(buffer, controller.signal);
        if (runId !== analysisRunIdRef.current) return;

        setSelectedId(null);
        setShowDocDropzone(false);
        setStagedDoc({
          kind: 'docx',
          fileName,
          fileSize: buffer.byteLength,
          inspected,
        });
      } catch (err) {
        if (isAbortError(err) || runId !== analysisRunIdRef.current) return;
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to parse Word (.docx) document.',
        );
      } finally {
        if (runId === analysisRunIdRef.current) {
          analysisAbortRef.current = null;
          setIsAnalyzing(false);
          setAnalysisStage('');
          setAnalyzingFile(null);
        }
      }
    },
    [beginAnalysisRun],
  );

  const handleAnalyzeSelectedPages = async (selectedPages: number[]) => {
    if (!stagedDoc) return;
    const activeDoc = stagedDoc;
    const { runId, controller } = beginAnalysisRun();

    setErrorMsg(null);
    setStagedDoc(null);
    setIsAnalyzing(true);
    setPreviewImageUrl(null);
    setAnalyzingFile({
      fileName: activeDoc.fileName,
      kind: activeDoc.kind,
      fileSize: activeDoc.fileSize,
    });

    try {
      let text: string | undefined;
      let images: string[] = [];

      if (activeDoc.kind === 'pdf') {
        setAnalysisStage(
          `Extracting ${selectedPages.length} selected PDF page(s)...`,
        );
        const extracted = await extractPdfSelectedPages(
          activeDoc.buffer,
          selectedPages,
          { signal: controller.signal },
        );
        if (runId !== analysisRunIdRef.current) return;

        text = extracted.text || undefined;
        images = extracted.renderedPages;
        setAnalysisStage(
          extracted.usedOcrFallback
            ? `Rendered ${extracted.renderedPages.length} scanned page(s) — analyzing with AI...`
            : `Extracted ${extracted.pageCount} page(s) — breaking down tasks with AI...`,
        );
      } else {
        setAnalysisStage(
          `Extracting ${selectedPages.length} selected Word section(s)...`,
        );
        text = extractDocxSelectedSections(activeDoc.inspected, selectedPages);
        setAnalysisStage('Breaking down selected Word sections with AI...');
      }

      const aiResult = await analyzeAssignmentWithAI(
        {
          text,
          images,
          sourceLabel: `${activeDoc.fileName} (pages: ${selectedPages.join(', ')})`,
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
        sourceType: activeDoc.kind,
        sourceLabel: activeDoc.fileName,
      };

      const nextList = await upsertAssignment(created);
      if (runId !== analysisRunIdRef.current) return;
      setAssignments(nextList);
      setSelectedId(created.id);
    } catch (err) {
      if (isAbortError(err) || runId !== analysisRunIdRef.current) return;
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to analyze selected pages.',
      );
    } finally {
      if (runId === analysisRunIdRef.current) {
        analysisAbortRef.current = null;
        setIsAnalyzing(false);
        setAnalysisStage('');
        setAnalyzingFile(null);
      }
    }
  };

  const handlePendingIngestion = useCallback(
    async (ingestion: PendingIngestion) => {
      if (processedIdsRef.current.has(ingestion.id)) return;
      processedIdsRef.current.add(ingestion.id);
      await clearPendingIngestion();

      if (ingestion.kind === 'open-pdf-upload') {
        setSelectedId(null);
        setStagedDoc(null);
        setShowDocDropzone(true);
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
          await stagePdfBufferForSelection(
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
        setShowDocDropzone(false);
        setStagedDoc(null);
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
    [beginAnalysisRun, stagePdfBufferForSelection],
  );

  useEffect(() => {
    let mounted = true;
    let detachListeners: (() => void) | null = null;

    const onMessage = (rawMessage: unknown) => {
      const message = rawMessage as ExtensionMessage;
      if (message?.type === 'PENDING_INGESTION_READY') {
        void handlePendingIngestion(message.ingestion);
      } else if (message?.type === 'QUEUE_UPDATED') {
        setSelectedId(null);
        setQueuedShots(message.shots);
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
      if (changes[STORAGE_KEYS.MULTI_CAPTURE_MODE]) {
        const nextMulti = changes[STORAGE_KEYS.MULTI_CAPTURE_MODE].newValue;
        setMultiCaptureModeState(
          nextMulti === undefined ? true : Boolean(nextMulti),
        );
      }
      if (changes[STORAGE_KEYS.QUEUED_SHOTS]) {
        const next = changes[STORAGE_KEYS.QUEUED_SHOTS].newValue;
        setQueuedShots(Array.isArray(next) ? (next as QueuedShot[]) : []);
      }
      if (changes[STORAGE_KEYS.ACTIVE_TIMER]) {
        const nextTimer = changes[STORAGE_KEYS.ACTIVE_TIMER].newValue;
        setActiveTimer(
          nextTimer ? (nextTimer as ActiveTimerState) : null,
        );
      }
      if (changes[STORAGE_KEYS.FOCUS_MODE_BY_ASSIGNMENT]) {
        const nextMap = changes[STORAGE_KEYS.FOCUS_MODE_BY_ASSIGNMENT].newValue;
        setFocusModeByAssignment(
          nextMap && typeof nextMap === 'object' && !Array.isArray(nextMap)
            ? (nextMap as Record<string, boolean>)
            : {},
        );
      }
    };

    void (async () => {
      const [
        loadedAssignments,
        loadedSettings,
        multiMode,
        shots,
        loadedTimer,
        loadedFocusMap,
        cap,
        b,
      ] = await Promise.all([
        getAssignments(),
        getSettings(),
        getMultiCaptureMode(),
        getQueuedShots(),
        getActiveTimer(),
        getFocusModeByAssignment(),
        inspectBuiltInAiCapability(),
        getBrowser(),
      ]);
      if (!mounted) return;
      setAssignments(loadedAssignments);
      setSettings(loadedSettings);
      settingsRef.current = loadedSettings;
      setMultiCaptureModeState(multiMode);
      setQueuedShots(shots);
      setActiveTimer(loadedTimer);
      setFocusModeByAssignment(loadedFocusMap);
      setBuiltInCap(cap);
      setNowMs(Date.now());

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

  const recordSubtaskElapsedSeconds = useCallback(
    async (assignmentId: string, subtaskId: string, deltaSeconds: number) => {
      if (deltaSeconds <= 0) return;
      const targetAssignment = assignmentsRef.current.find(
        (a) => a.id === assignmentId,
      );
      if (!targetAssignment) return;

      const updated: Assignment = {
        ...targetAssignment,
        subtasks: targetAssignment.subtasks.map((s) =>
          s.id === subtaskId
            ? { ...s, actualSeconds: (s.actualSeconds ?? 0) + deltaSeconds }
            : s,
        ),
        updatedAt: new Date().toISOString(),
      };
      const nextList = await upsertAssignment(updated);
      setAssignments(nextList);
    },
    [],
  );

  // Tick active timer every second and auto-finalize countdown completion
  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return;

    const checkTick = () => {
      const currentNow = Date.now();
      setNowMs(currentNow);

      const latest = activeTimerRef.current;
      if (!latest || latest.status !== 'running') return;

      const snap = computeTimerSnapshot(latest, currentNow);
      if (latest.mode === 'countdown' && snap.isFinished) {
        const completedTimer: ActiveTimerState = {
          ...latest,
          status: 'completed',
          accumulatedElapsedSeconds: snap.totalElapsedSeconds,
          flushedElapsedSeconds: snap.totalElapsedSeconds,
          startedAtMs: null,
        };
        setActiveTimer(completedTimer);
        activeTimerRef.current = completedTimer;
        void saveActiveTimer(completedTimer);
        void recordSubtaskElapsedSeconds(
          latest.assignmentId,
          latest.subtaskId,
          snap.unflushedElapsedSeconds,
        );
        if (settingsRef.current.timerSoundEnabled) {
          playGentleTimerChime();
        }
      }
    };

    checkTick();
    const interval = window.setInterval(checkTick, 1000);
    return () => window.clearInterval(interval);
  }, [activeTimer?.status, activeTimer?.subtaskId, recordSubtaskElapsedSeconds]);

  // Spacebar pauses/resumes the persistent Dashboard timer bar when displayed
  useEffect(() => {
    if (selectedId || !activeTimer || settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.code !== 'Space' && e.key !== ' ')
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable="true"], a, [role="tab"], [role="checkbox"], button:not([data-timer-toggle="true"])',
        )
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const current = activeTimerRef.current;
      if (!current) return;
      const snap = computeTimerSnapshot(current, Date.now());
      if (current.status === 'running' && !snap.isFinished) {
        void handlePauseTimer();
      } else {
        void handleResumeTimer();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () =>
      window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [selectedId, activeTimer, settingsOpen]);

  const handleToggleMultiCapture = async () => {
    const next = !multiCaptureMode;
    setMultiCaptureModeState(next);
    await setMultiCaptureMode(next);
    if (next) {
      setSelectedId(null);
      setShowDocDropzone(false);
    }
  };

  const handleCaptureTab = async () => {
    setErrorMsg(null);
    try {
      const b = await getBrowser();
      if (!b) return;
      const res = (await b.runtime.sendMessage({
        type: 'CAPTURE_VISIBLE_TAB',
      } satisfies ExtensionMessage)) as ActionResponse<PendingIngestion | QueuedShot[]>;
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Could not capture the visible tab.');
      } else if (Array.isArray(res.data)) {
        setSelectedId(null);
        setQueuedShots(res.data);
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

  const handleRemoveQueuedShot = async (id: string) => {
    const next = queuedShots.filter((s) => s.id !== id);
    setQueuedShots(next);
    await saveQueuedShots(next);
  };

  const handleMoveQueuedShot = async (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= queuedShots.length || fromIdx === toIdx) return;
    const next = [...queuedShots];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setQueuedShots(next);
    await saveQueuedShots(next);
  };

  const handleClearQueuedShots = async () => {
    setQueuedShots([]);
    await clearQueuedShots();
  };

  const handleAnalyzeStitchedShots = async () => {
    if (queuedShots.length === 0) return;
    const { runId, controller } = beginAnalysisRun();
    const shotsSnapshot = [...queuedShots];

    setErrorMsg(null);
    setIsAnalyzing(true);
    setAnalysisStage(
      shotsSnapshot.length > 1
        ? `Stitching ${shotsSnapshot.length} captured shots...`
        : 'Preparing captured image...',
    );

    try {
      const stitched = await stitchImagesVertically(
        shotsSnapshot.map((s) => s.imageDataUrl),
      );
      if (runId !== analysisRunIdRef.current) return;

      setPreviewImageUrl(stitched.stitchedDataUrl);
      setAnalysisStage(
        shotsSnapshot.length > 1
          ? `Analyzing stitched ${shotsSnapshot.length}-shot prompt via multimodal AI...`
          : 'Extracting deadline & subtasks via multimodal AI...',
      );

      const firstLabel =
        shotsSnapshot[0].sourceTitle || shotsSnapshot[0].sourceUrl;
      const aiResult = await analyzeAssignmentWithAI(
        {
          images: [stitched.stitchedDataUrl],
          sourceLabel: firstLabel
            ? `${firstLabel} (${shotsSnapshot.length} stitched shots)`
            : `${shotsSnapshot.length} stitched shots`,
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
        sourceType:
          shotsSnapshot.length > 1
            ? 'multi-capture'
            : shotsSnapshot[0].sourceType,
        sourceLabel: firstLabel,
      };

      const nextList = await upsertAssignment(created);
      if (runId !== analysisRunIdRef.current) return;
      setAssignments(nextList);
      setSelectedId(created.id);
      setQueuedShots([]);
      await clearQueuedShots();
    } catch (err) {
      if (isAbortError(err) || runId !== analysisRunIdRef.current) return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to stitch and analyze captured shots.',
      );
    } finally {
      if (runId === analysisRunIdRef.current) {
        analysisAbortRef.current = null;
        setIsAnalyzing(false);
        setAnalysisStage('');
        setPreviewImageUrl(null);
      }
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

  const handleFileSelected = async ({ file, kind }: SelectedDocumentFile) => {
    const buffer = await file.arrayBuffer();
    if (kind === 'pdf') {
      await stagePdfBufferForSelection(buffer, file.name);
    } else {
      await stageDocxBufferForSelection(buffer, file.name);
    }
  };

  const handleUpdateAssignment = async (updated: Assignment) => {
    const nextList = await upsertAssignment(updated);
    setAssignments(nextList);
  };

  const handleToggleDashboardSubtask = async (
    assignmentId: string,
    subtaskId: string,
  ) => {
    const target = assignmentsRef.current.find((a) => a.id === assignmentId);
    if (!target) return;
    const updated: Assignment = {
      ...target,
      subtasks: target.subtasks.map((s) =>
        s.id === subtaskId ? { ...s, completed: !s.completed } : s,
      ),
      updatedAt: new Date().toISOString(),
    };
    await handleUpdateAssignment(updated);
  };

  const handleDeleteAssignment = async (id: string) => {
    const nextList = await deleteAssignment(id);
    setAssignments(nextList);
    setFocusModeByAssignment((prev) => {
      if (!(id in prev)) return prev;
      const { [id]: _removed, ...rest } = prev;
      return rest;
    });
    if (selectedId === id) {
      setSelectedId(null);
    }
  };

  const handleAssignmentFocusModeChange = (assignmentId: string, enabled: boolean) => {
    setFocusModeByAssignment((prev) => ({ ...prev, [assignmentId]: enabled }));
    void setAssignmentFocusMode(assignmentId, enabled);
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

  const handleStartTimer = async (
    subtask: Subtask,
    mode: TimerMode = 'countdown',
    warmUp = false,
    extraMinutes = 0,
  ) => {
    if (!selectedAssignment) return;
    const now = Date.now();

    // Flush any previously running/paused timer before switching subtasks
    if (activeTimerRef.current) {
      const { nextTimer, deltaSecondsToRecord } = pauseTimerState(
        activeTimerRef.current,
        now,
      );
      await recordSubtaskElapsedSeconds(
        nextTimer.assignmentId,
        nextTimer.subtaskId,
        deltaSecondsToRecord,
      );
    }

    const durationMinutes = warmUp
      ? 5
      : Math.max(
          1,
          applyBufferMinutes(
            subtask.estimatedMinutes,
            settingsRef.current.bufferMultiplier,
          ) + extraMinutes,
        );

    const created = createTimerState({
      assignmentId: selectedAssignment.id,
      subtaskId: subtask.id,
      durationMinutes,
      mode,
      autoStart: true,
      isWarmUp: warmUp,
      nowMs: now,
    });
    setNowMs(now);
    setActiveTimer(created);
    await saveActiveTimer(created);
  };

  const handlePauseTimer = async () => {
    const current = activeTimerRef.current;
    if (!current) return;
    const now = Date.now();
    const { nextTimer, deltaSecondsToRecord } = pauseTimerState(current, now);
    setNowMs(now);
    setActiveTimer(nextTimer);
    await saveActiveTimer(nextTimer);
    await recordSubtaskElapsedSeconds(
      current.assignmentId,
      current.subtaskId,
      deltaSecondsToRecord,
    );
  };

  const handleResumeTimer = async () => {
    const current = activeTimerRef.current;
    if (!current) return;
    const now = Date.now();
    const next = resumeTimerState(current, now);
    setNowMs(now);
    setActiveTimer(next);
    await saveActiveTimer(next);
  };

  const handleResetTimer = async () => {
    const current = activeTimerRef.current;
    if (!current) return;
    const { nextTimer, deltaSecondsToRecord } = resetTimerState(current);
    setActiveTimer(nextTimer);
    await saveActiveTimer(nextTimer);
    await recordSubtaskElapsedSeconds(
      current.assignmentId,
      current.subtaskId,
      deltaSecondsToRecord,
    );
  };

  const handleAddFiveMin = async () => {
    const current = activeTimerRef.current;
    if (!current) return;
    const now = Date.now();
    const { nextTimer, deltaSecondsToRecord } = addMinutesToTimerState(
      current,
      5,
      now,
    );
    setNowMs(now);
    setActiveTimer(nextTimer);
    await saveActiveTimer(nextTimer);
    await recordSubtaskElapsedSeconds(
      current.assignmentId,
      current.subtaskId,
      deltaSecondsToRecord,
    );
  };

  const handleSetTimerMinutes = async (minutes: number) => {
    const current = activeTimerRef.current;
    if (!current || current.status === 'running') return;
    const now = Date.now();
    const { nextTimer, deltaSecondsToRecord } =
      setRemainingMinutesOnTimerState(current, minutes, now);
    activeTimerRef.current = nextTimer;
    setNowMs(now);
    setActiveTimer(nextTimer);
    await saveActiveTimer(nextTimer);
    await recordSubtaskElapsedSeconds(
      current.assignmentId,
      current.subtaskId,
      deltaSecondsToRecord,
    );
  };

  const handleSwitchTimerMode = async (mode: TimerMode) => {
    const current = activeTimerRef.current;
    if (!current || current.mode === mode) return;
    const now = Date.now();
    const { nextTimer, deltaSecondsToRecord } = pauseTimerState(current, now);
    const switched: ActiveTimerState = {
      ...nextTimer,
      mode,
      status: 'paused',
    };
    setNowMs(now);
    setActiveTimer(switched);
    await saveActiveTimer(switched);
    await recordSubtaskElapsedSeconds(
      current.assignmentId,
      current.subtaskId,
      deltaSecondsToRecord,
    );
  };

  const handleDismissTimer = async () => {
    const current = activeTimerRef.current;
    if (current) {
      const { deltaSecondsToRecord } = pauseTimerState(current, Date.now());
      await recordSubtaskElapsedSeconds(
        current.assignmentId,
        current.subtaskId,
        deltaSecondsToRecord,
      );
    }
    setActiveTimer(null);
    await clearActiveTimer();
  };

  const updateSubtaskMicroSteps = async (
    subtaskId: string,
    updater: (existing: NonNullable<Subtask['microSteps']>) => NonNullable<Subtask['microSteps']>,
  ) => {
    if (!selectedAssignment) return;
    const updated: Assignment = {
      ...selectedAssignment,
      subtasks: selectedAssignment.subtasks.map((s) =>
        s.id === subtaskId
          ? { ...s, microSteps: updater(s.microSteps ?? []) }
          : s,
      ),
      updatedAt: new Date().toISOString(),
    };
    await handleUpdateAssignment(updated);
  };

  const handleGenerateMicroSteps = async (subtaskId: string) => {
    if (!selectedAssignment) return;
    const target = selectedAssignment.subtasks.find((s) => s.id === subtaskId);
    if (!target) return;

    setMicroStepErrorById((prev) => ({ ...prev, [subtaskId]: null }));
    setGeneratingMicroForId(subtaskId);
    try {
      const microSteps = await breakDownIntoMicroStepsWithAI(
        selectedAssignment.assignmentTitle,
        selectedAssignment.summary,
        target,
        settingsRef.current,
      );
      await updateSubtaskMicroSteps(subtaskId, () => microSteps);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not generate AI micro-steps.';
      setMicroStepErrorById((prev) => ({ ...prev, [subtaskId]: msg }));
    } finally {
      setGeneratingMicroForId(null);
    }
  };

  const handleFallbackMicroSteps = (subtaskId: string) => {
    if (!selectedAssignment) return;
    const target = selectedAssignment.subtasks.find((s) => s.id === subtaskId);
    if (!target) return;
    const starterSteps = generateFallbackMicroSteps(target);
    setMicroStepErrorById((prev) => ({ ...prev, [subtaskId]: null }));
    void updateSubtaskMicroSteps(subtaskId, () => starterSteps);
  };

  const handleToggleMicroStep = (subtaskId: string, microId: string) => {
    void updateSubtaskMicroSteps(subtaskId, (existing) =>
      existing.map((m) =>
        m.id === microId ? { ...m, completed: !m.completed } : m,
      ),
    );
  };

  const handleAddMicroStep = (
    subtaskId: string,
    title: string,
    minutes: number,
  ) => {
    const step = createMicroStep(title, minutes);
    void updateSubtaskMicroSteps(subtaskId, (existing) => [...existing, step]);
  };

  const handleDeleteMicroStep = (subtaskId: string, microId: string) => {
    void updateSubtaskMicroSteps(subtaskId, (existing) =>
      existing.filter((m) => m.id !== microId),
    );
  };

  const toggleQuickTheme = async () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    await handleSaveSettings({ ...settings, theme: nextTheme });
  };

  const showMultiTray =
    !isAnalyzing &&
    !selectedAssignment &&
    (multiCaptureMode || queuedShots.length > 0);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="flex items-center gap-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <BrandMark className="w-7 h-7 shrink-0" />
            <div>
              <h1 className="text-base font-medium text-[var(--text-primary)] leading-none">
                Assignable
              </h1>
              <p className="text-xs text-[var(--text-muted)] mt-1 leading-none">
                Study task planner
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void toggleQuickTheme()}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] active:scale-[0.98] transition-colors duration-150 ease-craft"
              aria-label="Toggle color theme"
              title="Toggle light/dark mode"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={1.5} />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="relative w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] active:scale-[0.98] transition-colors duration-150 ease-craft"
              aria-label="Open settings"
              title="Settings"
            >
              <SettingsIcon className="w-4 h-4" strokeWidth={1.5} />
              {!hasReadyAi && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--warning)] ring-2 ring-[var(--bg-surface)]" />
              )}
            </button>
          </div>
        </div>

        {/* Capture Action Strip */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={isAnalyzing || activeTab?.isRestricted}
            onClick={() => void handleStartSnip()}
            className="btn-primary inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg disabled:opacity-45 text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
            title={
              activeTab?.isRestricted
                ? 'Snipping unavailable on browser internal pages'
                : 'Select a region on the page'
            }
          >
            <Crop className="w-4 h-4" strokeWidth={1.5} />
            Snip Area
          </button>

          <button
            type="button"
            disabled={isAnalyzing || activeTab?.isRestricted}
            onClick={() => void handleCaptureTab()}
            className="surface-card inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] disabled:opacity-45 text-[var(--text-primary)] text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
            title="Capture visible browser viewport"
          >
            <Camera className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
            Capture Tab
          </button>

          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => {
              setSelectedId(null);
              setStagedDoc(null);
              setShowDocDropzone((v) => !v);
            }}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg border text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft ${
              showDocDropzone
                ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-ink)]'
                : 'surface-card hover:bg-[var(--bg-raised)] hover:border-[var(--border-strong)] text-[var(--text-primary)]'
            }`}
          >
            <FileUp className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
            PDF / Word
          </button>
        </div>

        {/* Multi-Shot Mode Toggle */}
        <div className="mt-2">
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => void handleToggleMultiCapture()}
            className={`w-full h-8 inline-flex items-center justify-between px-3 rounded-lg border text-xs font-medium transition-colors duration-150 ease-craft ${
              multiCaptureMode || queuedShots.length > 0
                ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
              <span>Multi-Shot Stitcher</span>
            </span>
            <span className="inline-flex items-center gap-2">
              {queuedShots.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--accent)] text-[var(--accent-fg)] font-mono tabular text-[11px] font-medium">
                  {queuedShots.length} queued
                </span>
              )}
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-150 ease-craft ${
                  multiCaptureMode || queuedShots.length > 0
                    ? 'bg-[var(--accent)]'
                    : 'bg-[var(--bg-raised)] border border-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full bg-white shadow-soft transition-transform duration-150 ease-craft ${
                    multiCaptureMode || queuedShots.length > 0
                      ? 'translate-x-3.5'
                      : 'translate-x-0.5'
                  }`}
                />
              </span>
            </span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 space-y-4 overflow-y-auto">
        {/* AI Setup / Built-in AI Readiness Banner */}
        {!hasReadyAi && (
          <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-tint)] p-3 flex items-start justify-between gap-3">
            <div className="text-xs text-[var(--text-primary)] space-y-1">
              <p className="font-medium text-[var(--warning)]">
                {builtInCap?.availability === 'downloadable' ||
                builtInCap?.availability === 'downloading'
                  ? 'Enable Built-in AI or add an API key'
                  : 'API key required for AI breakdowns'}
              </p>
              <p className="text-xs text-[var(--text-secondary)] leading-snug">
                {builtInCap?.availability === 'downloadable' ||
                builtInCap?.availability === 'downloading'
                  ? 'Download Chrome’s on-device model in Settings (no key needed) or paste a free Gemini / OpenRouter key.'
                  : 'Add a free Google Gemini, OpenRouter, or Mistral key in Settings to extract assignments.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="shrink-0 h-8 px-3 rounded-lg border border-[var(--warning-border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] text-xs font-medium text-[var(--warning)] active:scale-[0.98] transition-colors duration-150 ease-craft"
            >
              {builtInCap?.availability === 'downloadable' ? 'Set up AI' : 'Add key'}
            </button>
          </div>
        )}

        {/* Active PDF Tab Detection Banner */}
        {activeTab?.isPdf && !isAnalyzing && (
          <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-tint)] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  PDF open in active tab
                </p>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  {activeTab.title}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleParseActivePdf()}
              className="shrink-0 h-8 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium shadow-soft active:scale-[0.98] transition-colors duration-150 ease-craft"
            >
              Select pages
            </button>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div className="rounded-xl border border-[var(--negative-border)] bg-[var(--negative-tint)] p-3 flex items-start gap-2.5 text-xs text-[var(--text-primary)]">
            <AlertCircle className="w-4 h-4 text-[var(--negative)] shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="flex-1 space-y-1">
              <p className="font-medium leading-relaxed text-[var(--negative)]">{errorMsg}</p>
              {errorMsg.toLowerCase().includes('api key') && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="text-xs font-medium text-[var(--accent-ink)] underline hover:no-underline"
                >
                  Open Settings
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
            activeFile={analyzingFile}
            onCancel={handleCancelAnalysis}
          />
        )}

        {/* Multi-Shot Capture Stitcher Tray */}
        {showMultiTray && (
          <MultiCaptureTray
            shots={queuedShots}
            isRestrictedTab={Boolean(activeTab?.isRestricted)}
            onSnipNext={() => void handleStartSnip()}
            onCaptureNext={() => void handleCaptureTab()}
            onRemoveShot={(id) => void handleRemoveQueuedShot(id)}
            onMoveShot={(fromIdx, toIdx) => void handleMoveQueuedShot(fromIdx, toIdx)}
            onClearAll={() => void handleClearQueuedShots()}
            onAnalyzeStitched={() => void handleAnalyzeStitchedShots()}
          />
        )}

        {/* Document Dropzone (PDF & Word .docx) */}
        {showDocDropzone && !isAnalyzing && (
          <DocumentDropzone
            onFileSelected={(selected) => void handleFileSelected(selected)}
            onClose={() => setShowDocDropzone(false)}
          />
        )}

        {/* Page / Section Selector Card */}
        {stagedDoc && !isAnalyzing && (
          <DocumentSelectorCard
            fileName={stagedDoc.fileName}
            fileSize={stagedDoc.fileSize}
            docType={stagedDoc.kind}
            totalPages={
              stagedDoc.kind === 'pdf'
                ? stagedDoc.pageCount
                : stagedDoc.inspected.pageCount
            }
            pages={
              stagedDoc.kind === 'pdf'
                ? stagedDoc.pages
                : stagedDoc.inspected.pages
            }
            onAnalyzeSelected={(pages) => void handleAnalyzeSelectedPages(pages)}
            onCancel={() => setStagedDoc(null)}
          />
        )}

        {/* Workspace View: Detail vs Dashboard */}
        {selectedAssignment ? (
          <AssignmentDetailView
            assignment={selectedAssignment}
            bufferMultiplier={settings.bufferMultiplier}
            defaultFocusMode={
              focusModeByAssignment[selectedAssignment.id] ??
              settings.defaultFocusMode
            }
            onFocusModeChange={(enabled) =>
              handleAssignmentFocusModeChange(selectedAssignment.id, enabled)
            }
            breakingSubtaskId={breakingSubtaskId}
            generatingMicroForId={generatingMicroForId}
            microStepErrorById={microStepErrorById}
            activeTimer={activeTimer}
            nowMs={nowMs}
            onBack={() => setSelectedId(null)}
            onUpdate={(updated) => void handleUpdateAssignment(updated)}
            onBreakdownSubtask={handleBreakdownSubtask}
            onGenerateMicroSteps={handleGenerateMicroSteps}
            onFallbackMicroSteps={handleFallbackMicroSteps}
            onToggleMicroStep={handleToggleMicroStep}
            onAddMicroStep={handleAddMicroStep}
            onDeleteMicroStep={handleDeleteMicroStep}
            onStartTimer={(subtask, mode, warmUp, extraMinutes) =>
              void handleStartTimer(subtask, mode, warmUp, extraMinutes)
            }
            onPauseTimer={() => void handlePauseTimer()}
            onResumeTimer={() => void handleResumeTimer()}
            onResetTimer={() => void handleResetTimer()}
            onAddFiveMin={() => void handleAddFiveMin()}
            onSetTimerMinutes={(minutes) => void handleSetTimerMinutes(minutes)}
            onSwitchTimerMode={(mode) => void handleSwitchTimerMode(mode)}
            onDismissTimer={() => void handleDismissTimer()}
          />
        ) : (
          <section className="space-y-3">
            {/* Persistent Active Timer Bar when browsing Dashboard */}
            {activeTimer && (() => {
              const timerAssign = assignments.find(
                (a) => a.id === activeTimer.assignmentId,
              );
              const timerTask = timerAssign?.subtasks.find(
                (s) => s.id === activeTimer.subtaskId,
              );
              if (!timerAssign || !timerTask) return null;
              const snap = computeTimerSnapshot(activeTimer, nowMs);
              const displaySec =
                activeTimer.mode === 'countdown'
                  ? snap.remainingSeconds
                  : snap.totalElapsedSeconds;
              const isRunning = activeTimer.status === 'running' && !snap.isFinished;

              return (
                <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--bg-surface)] px-3 py-2.5 flex items-center justify-between gap-2 shadow-soft">
                  <button
                    type="button"
                    onClick={() => setSelectedId(timerAssign.id)}
                    className="min-w-0 flex items-center gap-2.5 text-left"
                  >
                    <Timer className="w-4 h-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {timerTask.title}
                      </div>
                      <div className="text-xs font-mono tabular text-[var(--accent-ink)] truncate">
                        {formatTimerClock(displaySec)} · {timerAssign.assignmentTitle}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isRunning ? (
                      <button
                        type="button"
                        data-timer-toggle="true"
                        onClick={() => void handlePauseTimer()}
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--warning-border)] bg-[var(--warning-tint)] text-[var(--warning)] active:scale-[0.98] transition-colors duration-150 ease-craft"
                        aria-label="Pause active timer"
                        title="Pause timer"
                      >
                        <Pause className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-timer-toggle="true"
                        onClick={() => void handleResumeTimer()}
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] active:scale-[0.98] transition-colors duration-150 ease-craft"
                        aria-label="Resume active timer"
                        title="Resume timer"
                      >
                        <Play className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedId(timerAssign.id)}
                      className="h-8 px-2.5 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 ease-craft"
                    >
                      Open
                    </button>
                  </div>
                </div>
              );
            })()}
            <div className="flex items-center justify-between pt-1">
              <h2 className="text-sm font-medium text-[var(--text-secondary)]">
                Active assignments{' '}
                <span className="font-mono tabular text-xs text-[var(--text-muted)]">
                  ({sortedAssignments.length})
                </span>
              </h2>
              {settings.bufferMultiplier !== 1 && (
                <span className="text-xs font-mono tabular px-2 py-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                  {settings.bufferMultiplier}x study buffer
                </span>
              )}
            </div>

            {sortedAssignments.length === 0 &&
            !isAnalyzing &&
            !showDocDropzone &&
            !stagedDoc &&
            !showMultiTray ? (
              <div className="surface-card rounded-xl p-6 text-center space-y-3.5">
                <IllosUploadArt className="mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-sm font-medium text-[var(--text-primary)]">
                    Break down an assignment
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-xs mx-auto">
                    Snip a webpage prompt, stitch multi-page screenshots, or upload a PDF or Word doc and pick specific pages
                  </p>
                </div>
                <div className="pt-1 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={activeTab?.isRestricted}
                    onClick={() => void handleStartSnip()}
                    className="btn-primary inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg disabled:opacity-45 text-xs font-medium active:scale-[0.98] transition-colors duration-150 ease-craft"
                  >
                    <Crop className="w-4 h-4" strokeWidth={1.5} />
                    Snip prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDocDropzone(true)}
                    className="surface-card inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg hover:bg-[var(--bg-raised)] text-xs font-medium text-[var(--text-primary)] active:scale-[0.98] transition-colors duration-150 ease-craft"
                  >
                    <FileUp className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
                    PDF / Word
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
                    onToggleSubtask={(assignmentId, subtaskId) =>
                      void handleToggleDashboardSubtask(assignmentId, subtaskId)
                    }
                  />
                ))}
              </div>
            )}

            {sortedAssignments.length > 0 && (
              <div className="flex items-center justify-center gap-1.5 pt-2 text-xs text-[var(--text-muted)]">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                Sorted by nearest due date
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
        onBuiltInStatusChange={setBuiltInCap}
      />
    </div>
  );
};
