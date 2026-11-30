export type Priority = 'high' | 'medium' | 'low';
export type Confidence = 'high' | 'medium' | 'low';
export type AIProvider = 'gemini' | 'openai';
export type ThemeMode = 'system' | 'light' | 'dark';
export type BufferMultiplier = 1.0 | 1.25 | 1.5;
export type SourceType = 'screenshot' | 'snip' | 'pdf';

export interface DeadlineInfo {
  rawText: string;
  isoDate: string | null;
  confidence: Confidence;
}

export interface Subtask {
  id: string;
  title: string;
  description: string;
  estimatedMinutes: number;
  priority: Priority;
  completed: boolean;
  groupId?: string;
  groupTitle?: string;
  colorTone?: 0 | 1;
}

export interface AIAssignmentOutput {
  assignmentTitle: string;
  courseOrSubject: string | null;
  deadline: DeadlineInfo;
  totalEstimatedMinutes: number;
  summary: string;
  subtasks: Subtask[];
  modelUsed?: string;
}

export interface Assignment extends AIAssignmentOutput {
  id: string;
  createdAt: string;
  updatedAt: string;
  sourceType: SourceType;
  sourceLabel?: string;
}

export interface UserSettings {
  provider: AIProvider;
  apiKeys: {
    gemini: string;
    openai: string;
  };
  models: {
    gemini: string;
    openai: string;
  };
  geminiAutoFallback: boolean;
  bufferMultiplier: BufferMultiplier;
  theme: ThemeMode;
}

export type PendingIngestion =
  | {
      id: string;
      kind: 'image';
      sourceType: 'screenshot' | 'snip';
      imageDataUrl: string;
      sourceUrl?: string;
      sourceTitle?: string;
      createdAt: number;
    }
  | {
      id: string;
      kind: 'pdf-tab';
      pdfUrl: string;
      sourceTitle?: string;
      createdAt: number;
    }
  | {
      id: string;
      kind: 'open-pdf-upload';
      createdAt: number;
    };

export interface SnipRect {
  x: number;
  y: number;
  width: number;
  height: number;
  devicePixelRatio: number;
}

export interface ActiveTabInfo {
  tabId: number;
  url: string;
  title: string;
  isPdf: boolean;
  isRestricted: boolean;
}

export type ExtensionMessage =
  | { type: 'GET_ACTIVE_TAB_INFO' }
  | { type: 'CAPTURE_VISIBLE_TAB'; tabId?: number; windowId?: number }
  | { type: 'START_SNIP'; tabId?: number }
  | { type: 'SNIP_COMPLETE'; rect: SnipRect }
  | { type: 'SNIP_CANCELLED' }
  | { type: 'PARSE_ACTIVE_PDF'; pdfUrl: string; title?: string }
  | { type: 'REQUEST_PDF_UPLOAD' }
  | { type: 'FETCH_PDF_ARRAY_BUFFER'; url: string }
  | { type: 'PENDING_INGESTION_READY'; ingestion: PendingIngestion }
  | { type: 'SNIP_ERROR'; error: string };

export interface ActionResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}
