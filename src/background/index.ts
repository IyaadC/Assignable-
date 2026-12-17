import browser, { type Runtime, type Tabs } from 'webextension-polyfill';
import type {
  ActionResponse,
  ActiveTabInfo,
  ExtensionMessage,
  PendingIngestion,
  QueuedShot,
  SnipRect,
} from '../types';

const PENDING_INGESTION_KEY = 'assignable_pending_ingestion';
const ACTIVE_SNIP_CONTEXT_KEY = 'assignable_active_snip_context';
const MULTI_CAPTURE_MODE_KEY = 'assignable_multi_capture_mode';
const QUEUED_SHOTS_KEY = 'assignable_queued_shots';

interface ActiveSnipContext {
  tabId: number;
  windowId?: number;
  url?: string;
  title?: string;
  startedAt: number;
}

function isRestrictedUrl(url?: string): boolean {
  if (!url) return true;
  const lower = url.toLowerCase();
  return (
    lower.startsWith('chrome://') ||
    lower.startsWith('chrome-extension://') ||
    lower.startsWith('edge://') ||
    lower.startsWith('about:') ||
    lower.startsWith('devtools://') ||
    lower.startsWith('view-source:') ||
    lower.startsWith('moz-extension://') ||
    lower.startsWith('resource://') ||
    lower.startsWith('https://chromewebstore.google.com') ||
    lower.startsWith('https://chrome.google.com/webstore') ||
    lower.startsWith('https://microsoftedge.microsoft.com/addons') ||
    lower.startsWith('https://addons.mozilla.org')
  );
}

function isPdfUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.pathname.toLowerCase().endsWith('.pdf')) {
      return true;
    }
    const queryLower = parsed.search.toLowerCase();
    return queryLower.includes('.pdf');
  } catch {
    return url.toLowerCase().includes('.pdf');
  }
}

async function getCurrentTab(): Promise<Tabs.Tab | null> {
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  return tab ?? null;
}

function getTransientStorage() {
  return browser.storage.session ?? browser.storage.local;
}

async function saveActiveSnipContext(ctx: ActiveSnipContext): Promise<void> {
  await getTransientStorage().set({ [ACTIVE_SNIP_CONTEXT_KEY]: ctx });
}

async function consumeActiveSnipContext(): Promise<ActiveSnipContext | null> {
  const storageArea = getTransientStorage();
  const data = await storageArea.get(ACTIVE_SNIP_CONTEXT_KEY);
  const ctx = (data[ACTIVE_SNIP_CONTEXT_KEY] as ActiveSnipContext | undefined) ?? null;
  if (ctx) {
    await storageArea.remove(ACTIVE_SNIP_CONTEXT_KEY);
  }
  return ctx;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...chunk));
  }
  return btoa(parts.join(''));
}

async function blobToPngDataUrl(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  return `data:image/png;base64,${arrayBufferToBase64(buffer)}`;
}

async function cropImageDataUrl(dataUrl: string, rect: SnipRect): Promise<string> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);

  try {
    const dpr = rect.devicePixelRatio || 1;
    const sx = Math.max(0, Math.min(bitmap.width - 1, Math.round(rect.x * dpr)));
    const sy = Math.max(0, Math.min(bitmap.height - 1, Math.round(rect.y * dpr)));
    const sw = Math.max(1, Math.min(bitmap.width - sx, Math.round(rect.width * dpr)));
    const sh = Math.max(1, Math.min(bitmap.height - sy, Math.round(rect.height * dpr)));

    const canvas = new OffscreenCanvas(sw, sh);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D context on OffscreenCanvas.');
    }

    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
    const croppedBlob = await canvas.convertToBlob({ type: 'image/png' });
    return await blobToPngDataUrl(croppedBlob);
  } finally {
    bitmap.close();
  }
}

async function publishPendingIngestion(ingestion: PendingIngestion): Promise<void> {
  await browser.storage.local.set({ [PENDING_INGESTION_KEY]: ingestion });
  try {
    await browser.runtime.sendMessage({
      type: 'PENDING_INGESTION_READY',
      ingestion,
    } satisfies ExtensionMessage);
  } catch {
    // Side panel / sidebar may not be open yet; it will read PENDING_INGESTION_KEY on mount.
  }
}

async function routeCapturedImage(shot: QueuedShot): Promise<{
  queued: boolean;
  ingestion?: PendingIngestion;
  shots?: QueuedShot[];
}> {
  const data = await browser.storage.local.get([
    MULTI_CAPTURE_MODE_KEY,
    QUEUED_SHOTS_KEY,
  ]);
  const multiMode =
    data[MULTI_CAPTURE_MODE_KEY] === undefined
      ? true
      : Boolean(data[MULTI_CAPTURE_MODE_KEY]);
  const existingShots = Array.isArray(data[QUEUED_SHOTS_KEY])
    ? (data[QUEUED_SHOTS_KEY] as QueuedShot[])
    : [];

  if (multiMode || existingShots.length > 0) {
    const nextShots = [...existingShots, shot];
    await browser.storage.local.set({ [QUEUED_SHOTS_KEY]: nextShots });
    try {
      await browser.runtime.sendMessage({
        type: 'QUEUE_UPDATED',
        shots: nextShots,
      } satisfies ExtensionMessage);
    } catch {
      // Side panel will pick up QUEUED_SHOTS_KEY on mount or via storage.onChanged.
    }
    return { queued: true, shots: nextShots };
  }

  const ingestion: PendingIngestion = {
    id: shot.id,
    kind: 'image',
    sourceType: shot.sourceType,
    imageDataUrl: shot.imageDataUrl,
    sourceUrl: shot.sourceUrl,
    sourceTitle: shot.sourceTitle,
    createdAt: shot.createdAt,
  };
  await publishPendingIngestion(ingestion);
  return { queued: false, ingestion };
}

async function captureTabImage(windowId?: number): Promise<string> {
  const targetWindowId = windowId ?? (await getCurrentTab())?.windowId;
  if (targetWindowId === undefined) {
    throw new Error('No active browser window found to capture.');
  }
  return await browser.tabs.captureVisibleTab(targetWindowId, { format: 'png' });
}

browser.runtime.onInstalled.addListener(() => {
  if (typeof chrome !== 'undefined' && chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: false })
      .catch((err) => console.warn('Failed to set sidePanel behavior:', err));
  }
});

browser.runtime.onMessage.addListener(
  async (
    rawMessage: unknown,
    sender: Runtime.MessageSender,
  ): Promise<ActionResponse | undefined> => {
    const message = rawMessage as ExtensionMessage;
    if (!message || typeof message.type !== 'string') {
      return undefined;
    }

    try {
      switch (message.type) {
        case 'GET_ACTIVE_TAB_INFO': {
          const tab = await getCurrentTab();
          if (!tab || tab.id === undefined) {
            return { ok: false, error: 'No active browser tab found.' };
          }
          const url = tab.url ?? '';
          const info: ActiveTabInfo = {
            tabId: tab.id,
            url,
            title: tab.title ?? 'Untitled Tab',
            isPdf: isPdfUrl(url),
            isRestricted: isRestrictedUrl(url),
          };
          return { ok: true, data: info };
        }

        case 'CAPTURE_VISIBLE_TAB': {
          const tab = await getCurrentTab();
          if (!tab || tab.id === undefined) {
            return { ok: false, error: 'No active tab available to capture.' };
          }
          if (isRestrictedUrl(tab.url)) {
            return {
              ok: false,
              error:
                'This browser blocks screen capture on internal system pages and extension web stores. Switch to a regular webpage or upload a PDF.',
            };
          }

          const imageDataUrl = await captureTabImage(message.windowId ?? tab.windowId);
          const result = await routeCapturedImage({
            id: crypto.randomUUID(),
            sourceType: 'screenshot',
            imageDataUrl,
            sourceUrl: tab.url,
            sourceTitle: tab.title,
            createdAt: Date.now(),
          });
          return { ok: true, data: result.ingestion ?? result.shots };
        }

        case 'START_SNIP': {
          const tab = await getCurrentTab();
          const targetTabId = message.tabId ?? tab?.id;
          if (targetTabId === undefined) {
            return { ok: false, error: 'No active tab found for region snipping.' };
          }
          if (tab && isRestrictedUrl(tab.url)) {
            return {
              ok: false,
              error:
                'Region snipping cannot run on browser internal pages or extension web stores. Navigate to an assignment page first.',
            };
          }

          await saveActiveSnipContext({
            tabId: targetTabId,
            windowId: tab?.windowId,
            url: tab?.url,
            title: tab?.title,
            startedAt: Date.now(),
          });

          await browser.scripting.executeScript({
            target: { tabId: targetTabId },
            files: ['content/snipper.js'],
          });
          return { ok: true };
        }

        case 'SNIP_COMPLETE': {
          const snipContext = await consumeActiveSnipContext();
          const windowId =
            sender.tab?.windowId ??
            snipContext?.windowId ??
            (await getCurrentTab())?.windowId;
          const fullDataUrl = await captureTabImage(windowId);
          const croppedDataUrl = await cropImageDataUrl(fullDataUrl, message.rect);

          const result = await routeCapturedImage({
            id: crypto.randomUUID(),
            sourceType: 'snip',
            imageDataUrl: croppedDataUrl,
            sourceUrl: sender.tab?.url ?? snipContext?.url,
            sourceTitle: sender.tab?.title ?? snipContext?.title,
            createdAt: Date.now(),
          });
          return { ok: true, data: result.ingestion ?? result.shots };
        }

        case 'SNIP_CANCELLED': {
          await consumeActiveSnipContext();
          return { ok: true };
        }

        case 'PARSE_ACTIVE_PDF': {
          const ingestion: PendingIngestion = {
            id: crypto.randomUUID(),
            kind: 'pdf-tab',
            pdfUrl: message.pdfUrl,
            sourceTitle: message.title,
            createdAt: Date.now(),
          };
          await publishPendingIngestion(ingestion);
          return { ok: true, data: ingestion };
        }

        case 'REQUEST_PDF_UPLOAD': {
          const ingestion: PendingIngestion = {
            id: crypto.randomUUID(),
            kind: 'open-pdf-upload',
            createdAt: Date.now(),
          };
          await publishPendingIngestion(ingestion);
          return { ok: true, data: ingestion };
        }

        default: {
          return { ok: false, error: 'Unknown message type.' };
        }
      }
    } catch (err) {
      const messageText =
        err instanceof Error ? err.message : 'Unexpected background error.';
      return { ok: false, error: messageText };
    }
  },
);
