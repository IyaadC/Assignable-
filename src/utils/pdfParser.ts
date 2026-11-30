import * as pdfjsLib from 'pdfjs-dist';

let workerConfigured = false;

function ensurePdfWorker(): void {
  if (workerConfigured) return;
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL(
      'assets/pdf.worker.min.mjs',
    );
  } else {
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/assets/pdf.worker.min.mjs';
  }
  workerConfigured = true;
}

export interface ExtractedPdfResult {
  text: string;
  pageCount: number;
  renderedPages: string[];
  usedOcrFallback: boolean;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Processing was cancelled.', 'AbortError');
  }
}

export async function fetchPdfArrayBuffer(
  pdfUrl: string,
  externalSignal?: AbortSignal,
): Promise<ArrayBuffer> {
  throwIfAborted(externalSignal);

  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), 20000);
  const onExternalAbort = () => timeoutController.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const response = await fetch(pdfUrl, { signal: timeoutController.signal });
    if (!response.ok) {
      throw new Error(`Could not fetch PDF (HTTP ${response.status}).`);
    }
    return await response.arrayBuffer();
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DOMException('Processing was cancelled.', 'AbortError');
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Timed out while downloading the active PDF tab.');
    }
    if (pdfUrl.startsWith('file://')) {
      throw new Error(
        'Cannot read local file:// PDF directly. Enable "Allow access to file URLs" in chrome://extensions for Assignable, or drag and drop the PDF file here.',
      );
    }
    throw new Error(
      err instanceof Error
        ? `Unable to load active PDF: ${err.message}`
        : 'Unable to load active PDF. Try downloading and dropping the file directly.',
    );
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function extractPdfContent(
  buffer: ArrayBuffer,
  options: { maxTextPages?: number; maxImagePages?: number; signal?: AbortSignal } = {},
): Promise<ExtractedPdfResult> {
  ensurePdfWorker();
  throwIfAborted(options.signal);

  const maxTextPages = options.maxTextPages ?? 15;
  const maxImagePages = options.maxImagePages ?? 4;

  let pdfDocument: pdfjsLib.PDFDocumentProxy;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
    });
    pdfDocument = await loadingTask.promise;
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.toLowerCase().includes('password')) {
      throw new Error('This PDF is password-protected and cannot be parsed.');
    }
    throw new Error('This file does not appear to be a valid, readable PDF.');
  }

  throwIfAborted(options.signal);

  const totalPages = pdfDocument.numPages;
  if (totalPages === 0) {
    throw new Error('The PDF has zero pages.');
  }

  const pagesToRead = Math.min(totalPages, maxTextPages);
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pagesToRead; pageNum++) {
    throwIfAborted(options.signal);
    const page = await pdfDocument.getPage(pageNum);
    const content = await page.getTextContent();
    const parts: string[] = [];

    for (const item of content.items) {
      if ('str' in item) {
        parts.push(item.str);
        if (item.hasEOL) {
          parts.push('\n');
        } else {
          parts.push(' ');
        }
      }
    }

    const pageText = parts.join('').replace(/[ \t]+\n/g, '\n').trim();
    if (pageText) {
      pageTexts.push(`--- Page ${pageNum} ---\n${pageText}`);
    }
  }

  const combinedText = pageTexts.join('\n\n').trim();
  const renderedPages: string[] = [];
  let usedOcrFallback = false;

  if (combinedText.length < 80 && typeof document !== 'undefined') {
    usedOcrFallback = true;
    const renderCount = Math.min(totalPages, maxImagePages);
    for (let pageNum = 1; pageNum <= renderCount; pageNum++) {
      throwIfAborted(options.signal);
      const page = await pdfDocument.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      await page.render({
        canvasContext: ctx,
        viewport,
      }).promise;

      renderedPages.push(canvas.toDataURL('image/jpeg', 0.88));
    }
  }

  if (!combinedText && renderedPages.length === 0) {
    throw new Error('No readable text or visual pages could be extracted from this PDF.');
  }

  return {
    text: combinedText,
    pageCount: totalPages,
    renderedPages,
    usedOcrFallback,
  };
}
