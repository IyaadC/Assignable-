import * as pdfjsLib from 'pdfjs-dist';
import type { InspectedPage } from '../types';
import { getRuntimeUrl } from './browserApi';

let workerConfigured = false;

function ensurePdfWorker(): void {
  if (workerConfigured) return;
  pdfjsLib.GlobalWorkerOptions.workerSrc = getRuntimeUrl(
    'assets/pdf.worker.min.mjs',
  );
  workerConfigured = true;
}

export interface ExtractedPdfResult {
  text: string;
  pageCount: number;
  renderedPages: string[];
  usedOcrFallback: boolean;
}

export interface InspectedPdfResult {
  pageCount: number;
  pages: InspectedPage[];
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Processing was cancelled.', 'AbortError');
  }
}

async function openPdfDocument(
  buffer: ArrayBuffer,
  signal?: AbortSignal,
): Promise<pdfjsLib.PDFDocumentProxy> {
  ensurePdfWorker();
  throwIfAborted(signal);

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

  throwIfAborted(signal);
  if (pdfDocument.numPages === 0) {
    throw new Error('The PDF has zero pages.');
  }
  return pdfDocument;
}

async function readPageText(page: pdfjsLib.PDFPageProxy): Promise<string> {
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

  return parts.join('').replace(/[ \t]+\n/g, '\n').trim();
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
        'Cannot read local file:// PDF directly. Enable file URL access for Assignable in your browser extension settings, or drag and drop the PDF file here.',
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

export async function inspectPdfDocument(
  buffer: ArrayBuffer,
  options: { maxInspectPages?: number; signal?: AbortSignal } = {},
): Promise<InspectedPdfResult> {
  const pdfDocument = await openPdfDocument(buffer, options.signal);
  const totalPages = pdfDocument.numPages;
  const maxInspect = Math.min(totalPages, options.maxInspectPages ?? 40);
  const pages: InspectedPage[] = [];

  for (let pageNum = 1; pageNum <= maxInspect; pageNum++) {
    throwIfAborted(options.signal);
    const page = await pdfDocument.getPage(pageNum);
    const text = await readPageText(page);
    const singleLine = text.replace(/\s+/g, ' ').trim();
    const isScannedLikely = singleLine.length < 25;

    pages.push({
      pageNumber: pageNum,
      text,
      preview: isScannedLikely
        ? 'Scanned or image-based page (will render for AI vision)'
        : singleLine.length > 110
          ? `${singleLine.slice(0, 107)}...`
          : singleLine,
      charCount: text.length,
      isScannedLikely,
    });
  }

  return {
    pageCount: totalPages,
    pages,
  };
}

export async function extractPdfSelectedPages(
  buffer: ArrayBuffer,
  selectedPages: number[],
  options: { maxImagePages?: number; signal?: AbortSignal } = {},
): Promise<ExtractedPdfResult> {
  const pdfDocument = await openPdfDocument(buffer, options.signal);
  const totalPages = pdfDocument.numPages;
  const maxImagePages = options.maxImagePages ?? 6;

  const validPages = Array.from(new Set(selectedPages))
    .filter((p) => Number.isInteger(p) && p >= 1 && p <= totalPages)
    .sort((a, b) => a - b);

  if (validPages.length === 0) {
    throw new Error('Select at least one valid PDF page to analyze.');
  }

  const pageTexts: string[] = [];
  const sparsePages: number[] = [];

  for (const pageNum of validPages) {
    throwIfAborted(options.signal);
    const page = await pdfDocument.getPage(pageNum);
    const pageText = await readPageText(page);
    if (pageText) {
      pageTexts.push(`--- Page ${pageNum} ---\n${pageText}`);
    }
    if (pageText.length < 40) {
      sparsePages.push(pageNum);
    }
  }

  const combinedText = pageTexts.join('\n\n').trim();
  const renderedPages: string[] = [];
  let usedOcrFallback = false;

  // Render pages when overall extracted text is sparse or selected pages appear scanned
  if (
    (combinedText.length < 80 || sparsePages.length === validPages.length) &&
    typeof document !== 'undefined'
  ) {
    usedOcrFallback = true;
    const toRender = validPages.slice(0, maxImagePages);
    for (const pageNum of toRender) {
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
    throw new Error(
      'No readable text or visual pages could be extracted from the selected PDF pages.',
    );
  }

  return {
    text: combinedText,
    pageCount: validPages.length,
    renderedPages,
    usedOcrFallback,
  };
}

export async function extractPdfContent(
  buffer: ArrayBuffer,
  options: { maxTextPages?: number; maxImagePages?: number; signal?: AbortSignal } = {},
): Promise<ExtractedPdfResult> {
  const pdfDocument = await openPdfDocument(buffer, options.signal);
  const maxTextPages = Math.min(pdfDocument.numPages, options.maxTextPages ?? 15);
  const allPages = Array.from({ length: maxTextPages }, (_, i) => i + 1);
  return extractPdfSelectedPages(buffer, allPages, {
    maxImagePages: options.maxImagePages,
    signal: options.signal,
  });
}
