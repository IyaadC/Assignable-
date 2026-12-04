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
  Sparkles,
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
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { MultiCaptureTray } from '../components/MultiCaptureTray';
import { SettingsModal } from '../components/SettingsModal';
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
  getMultiCaptureMode,
  getQueuedShots,
  getSettings,
  saveActiveTimer,
  saveQueuedShots,
  saveSettings,
  setMultiCaptureMode,
  STORAGE_KEYS,
  upsertAssignment,
} from '../utils/storage';

type StagedDocument =
  | {
      kind: 'pdf';
      fileName: string;
      buffer: ArrayBuffer;
      pageCount: number;
      pages: InspectedPage[];
    }
  | {
      kind: 'docx';
      fileName: string;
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

  const [multiCaptureMode, setMultiCaptureModeState] = useState(false);
  const [queuedShots, setQueuedShots] = useState<QueuedShot[]>([]);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStage, setAnalysisStage] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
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
      setAnalysisStage('Inspecting Word document sections...');

      try {
        const inspected = await inspectDocxDocument(buffer, controller.signal);
        if (runId !== analysisRunIdRef.current) return;

        setSelectedId(null);
        setShowDocDropzone(false);
        setStagedDoc({
          kind: 'docx',
          fileName,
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
        setMultiCaptureModeState(
          Boolean(changes[STORAGE_KEYS.MULTI_CAPTURE_MODE].newValue),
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
    };

    void (async () => {
      const [
        loadedAssignments,
        loadedSettings,
        multiMode,
        shots,
        loadedTimer,
        cap,
        b,
      ] = await Promise.all([
        getAssignments(),
        getSettings(),
        getMultiCaptureMode(),
        getQueuedShots(),
        getActiveTimer(),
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
      if (multiCaptureMode) {
        setMultiCaptureModeState(false);
        await setMultiCaptureMode(false);
      }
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

  const handleStartTimer = async (
    subtask: Subtask,
    mode: TimerMode = 'countdown',
    warmUp = false,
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
      : applyBufferMinutes(
          subtask.estimatedMinutes,
          settingsRef.current.bufferMultiplier,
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
              {!hasReadyAi && (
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
              setStagedDoc(null);
              setShowDocDropzone((v) => !v);
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
              showDocDropzone
                ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/35 text-brand-800 dark:text-brand-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:border-brand-500 dark:hover:border-brand-400 text-slate-700 dark:text-slate-200'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            PDF / Word
          </button>
        </div>

        {/* Multi-Shot Mode Toggle */}
        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => void handleToggleMultiCapture()}
            className={`w-full inline-flex items-center justify-between px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
              multiCaptureMode || queuedShots.length > 0
                ? 'border-brand-500/60 bg-brand-50 dark:bg-brand-900/35 text-brand-900 dark:text-brand-200'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-slate-600 dark:text-slate-300 hover:border-brand-400'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" />
              <span>Multi-Shot Stitcher</span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                multiCaptureMode || queuedShots.length > 0
                  ? 'bg-brand-400 text-slate-950'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {queuedShots.length > 0
                ? `${queuedShots.length} queued`
                : multiCaptureMode
                  ? 'ON'
                  : 'OFF'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 space-y-4 overflow-y-auto">
        {/* AI Setup / Built-in AI Readiness Banner */}
        {!hasReadyAi && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/40 p-3 flex items-start justify-between gap-3">
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
              <p className="font-semibold">
                {builtInCap?.availability === 'downloadable' ||
                builtInCap?.availability === 'downloading'
                  ? 'Enable Built-in AI or add an API key'
                  : 'Free API key required'}
              </p>
              <p className="text-[11px] opacity-85">
                {builtInCap?.availability === 'downloadable' ||
                builtInCap?.availability === 'downloading'
                  ? 'Download Chrome’s free on-device model in Settings (no API key needed) or paste a free Gemini / OpenRouter key.'
                  : 'Add a free Google Gemini, OpenRouter, or Mistral API key in Settings to start breaking down assignments.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold transition-colors"
            >
              {builtInCap?.availability === 'downloadable' ? 'Setup AI' : 'Add Key'}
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
              Select Pages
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
            defaultFocusMode={settings.defaultFocusMode}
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
            onStartTimer={(subtask, mode, warmUp) =>
              void handleStartTimer(subtask, mode, warmUp)
            }
            onPauseTimer={() => void handlePauseTimer()}
            onResumeTimer={() => void handleResumeTimer()}
            onResetTimer={() => void handleResetTimer()}
            onAddFiveMin={() => void handleAddFiveMin()}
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
                <div className="rounded-xl border border-brand-500/45 bg-brand-50/85 dark:bg-emerald-950/35 px-3 py-2.5 flex items-center justify-between gap-2 shadow-soft">
                  <button
                    type="button"
                    onClick={() => setSelectedId(timerAssign.id)}
                    className="min-w-0 flex items-center gap-2 text-left"
                  >
                    <Timer className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">
                        {timerTask.title}
                      </div>
                      <div className="text-[10px] font-mono text-brand-800 dark:text-brand-300">
                        {formatTimerClock(displaySec)} · {timerAssign.assignmentTitle}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {isRunning ? (
                      <button
                        type="button"
                        onClick={() => void handlePauseTimer()}
                        className="p-1.5 rounded-lg bg-amber-400 text-slate-950"
                        aria-label="Pause active timer"
                      >
                        <Pause className="w-3 h-3 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleResumeTimer()}
                        className="p-1.5 rounded-lg bg-brand-400 text-slate-950"
                        aria-label="Resume active timer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedId(timerAssign.id)}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold"
                    >
                      Open
                    </button>
                  </div>
                </div>
              );
            })()}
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

            {sortedAssignments.length === 0 &&
            !isAnalyzing &&
            !showDocDropzone &&
            !stagedDoc &&
            !showMultiTray ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 p-6 text-center space-y-3">
                <div className="mx-auto w-11 h-11 rounded-2xl bg-brand-100 dark:bg-brand-900/40 flex items-center justify-center text-brand-700 dark:text-brand-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Turn any prompt into an action plan
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
                    Snip a single region, stitch 2–3+ shots of a long page, or upload a PDF / Word document and select specific pages.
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
                    onClick={() => setShowDocDropzone(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <FileUp className="w-3.5 h-3.5" />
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
        onBuiltInStatusChange={setBuiltInCap}
      />
    </div>
  );
};
