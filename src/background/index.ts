import type {
  ActionResponse,
  ActiveTabInfo,
  ExtensionMessage,
  PendingIngestion,
  SnipRect,
} from '../types';

const PENDING_INGESTION_KEY = 'assignable_pending_ingestion';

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
    lower.startsWith('https://chromewebstore.google.com') ||
    lower.startsWith('https://chrome.google.com/webstore')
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

async function getCurrentTab(): Promise<chrome.tabs.Tab | null> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab ?? null;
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
  await chrome.storage.local.set({ [PENDING_INGESTION_KEY]: ingestion });
  try {
    await chrome.runtime.sendMessage({
      type: 'PENDING_INGESTION_READY',
      ingestion,
    } satisfies ExtensionMessage);
  } catch {
    // Side panel may not be open yet; it will read PENDING_INGESTION_KEY on mount.
  }
}

async function captureTabImage(windowId?: number): Promise<string> {
  const targetWindowId = windowId ?? (await getCurrentTab())?.windowId;
  if (targetWindowId === undefined) {
    throw new Error('No active browser window found to capture.');
  }
  return await chrome.tabs.captureVisibleTab(targetWindowId, { format: 'png' });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch((err) => console.warn('Failed to set sidePanel behavior:', err));
});

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage,
    sender,
    sendResponse: (response: ActionResponse) => void,
  ) => {
    void (async () => {
      try {
        switch (message.type) {
          case 'GET_ACTIVE_TAB_INFO': {
            const tab = await getCurrentTab();
            if (!tab || tab.id === undefined) {
              sendResponse({ ok: false, error: 'No active browser tab found.' });
              return;
            }
            const url = tab.url ?? '';
            const info: ActiveTabInfo = {
              tabId: tab.id,
              url,
              title: tab.title ?? 'Untitled Tab',
              isPdf: isPdfUrl(url),
              isRestricted: isRestrictedUrl(url),
            };
            sendResponse({ ok: true, data: info });
            return;
          }

          case 'CAPTURE_VISIBLE_TAB': {
            const tab = await getCurrentTab();
            if (!tab || tab.id === undefined) {
              sendResponse({ ok: false, error: 'No active tab available to capture.' });
              return;
            }
            if (isRestrictedUrl(tab.url)) {
              sendResponse({
                ok: false,
                error:
                  'Chrome blocks screen capture on system pages (chrome://) and Web Store pages. Switch to a webpage or upload a PDF.',
              });
              return;
            }

            const imageDataUrl = await captureTabImage(message.windowId ?? tab.windowId);
            const ingestion: PendingIngestion = {
              id: crypto.randomUUID(),
              kind: 'image',
              sourceType: 'screenshot',
              imageDataUrl,
              sourceUrl: tab.url,
              sourceTitle: tab.title,
              createdAt: Date.now(),
            };
            await publishPendingIngestion(ingestion);
            sendResponse({ ok: true, data: ingestion });
            return;
          }

          case 'START_SNIP': {
            const tab = await getCurrentTab();
            const targetTabId = message.tabId ?? tab?.id;
            if (targetTabId === undefined) {
              sendResponse({ ok: false, error: 'No active tab found for region snipping.' });
              return;
            }
            if (tab && isRestrictedUrl(tab.url)) {
              sendResponse({
                ok: false,
                error:
                  'Region snipping cannot run on Chrome internal pages or the Chrome Web Store. Navigate to an assignment page first.',
              });
              return;
            }

            await chrome.scripting.executeScript({
              target: { tabId: targetTabId },
              files: ['content/snipper.js'],
            });
            sendResponse({ ok: true });
            return;
          }

          case 'SNIP_COMPLETE': {
            const windowId = sender.tab?.windowId ?? (await getCurrentTab())?.windowId;
            const fullDataUrl = await captureTabImage(windowId);
            const croppedDataUrl = await cropImageDataUrl(fullDataUrl, message.rect);

            const ingestion: PendingIngestion = {
              id: crypto.randomUUID(),
              kind: 'image',
              sourceType: 'snip',
              imageDataUrl: croppedDataUrl,
              sourceUrl: sender.tab?.url,
              sourceTitle: sender.tab?.title,
              createdAt: Date.now(),
            };
            await publishPendingIngestion(ingestion);
            sendResponse({ ok: true, data: ingestion });
            return;
          }

          case 'SNIP_CANCELLED': {
            sendResponse({ ok: true });
            return;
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
            sendResponse({ ok: true, data: ingestion });
            return;
          }

          case 'REQUEST_PDF_UPLOAD': {
            const ingestion: PendingIngestion = {
              id: crypto.randomUUID(),
              kind: 'open-pdf-upload',
              createdAt: Date.now(),
            };
            await publishPendingIngestion(ingestion);
            sendResponse({ ok: true, data: ingestion });
            return;
          }

          default: {
            sendResponse({ ok: false, error: 'Unknown message type.' });
          }
        }
      } catch (err) {
        const messageText = err instanceof Error ? err.message : 'Unexpected background error.';
        sendResponse({ ok: false, error: messageText });
      }
    })();

    return true;
  },
);
