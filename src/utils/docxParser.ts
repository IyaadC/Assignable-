import JSZip from 'jszip';
import type { InspectedPage } from '../types';

export interface InspectedDocxResult {
  pageCount: number;
  pages: InspectedPage[];
  headerText: string;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

interface ParsedXmlBlocks {
  pages: string[];
}

/**
 * Lightweight OOXML walker that extracts readable text, table cells,
 * and splits on Word page breaks (<w:br w:type="page"/> or <w:lastRenderedPageBreak/>).
 */
function parseWordXmlToPages(xml: string): ParsedXmlBlocks {
  const tokenRegex = /<[^>]+>|[^<]+/g;
  const pages: string[] = [];
  let currentPageLines: string[] = [];
  let currentParagraph = '';
  let inTextNode = false;
  let inTableRow = false;
  let cellCountInRow = 0;

  const flushParagraph = () => {
    const cleaned = currentParagraph.replace(/[ \t]+/g, ' ').trim();
    if (cleaned) {
      currentPageLines.push(cleaned);
    }
    currentParagraph = '';
  };

  const flushPage = () => {
    flushParagraph();
    const pageText = currentPageLines.join('\n').trim();
    if (pageText) {
      pages.push(pageText);
    }
    currentPageLines = [];
  };

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(xml)) !== null) {
    const token = match[0];
    if (!token.startsWith('<')) {
      if (inTextNode) {
        currentParagraph += decodeXmlEntities(token);
      }
      continue;
    }

    const isClosing = token.startsWith('</');
    const isSelfClosing = token.endsWith('/>');
    const tagMatch = token.match(/^<\/?([a-zA-Z0-9:_-]+)/);
    const tagName = tagMatch ? tagMatch[1] : '';

    if (tagName === 'w:t' || tagName === 'w:delText') {
      if (isClosing) {
        inTextNode = false;
      } else if (!isSelfClosing) {
        inTextNode = true;
      }
      continue;
    }

    if (tagName === 'w:tab') {
      currentParagraph += ' ';
      continue;
    }

    if (tagName === 'w:lastRenderedPageBreak') {
      flushPage();
      continue;
    }

    if (tagName === 'w:br') {
      if (/w:type\s*=\s*["']page["']/i.test(token)) {
        flushPage();
      } else {
        currentParagraph += '\n';
      }
      continue;
    }

    if (tagName === 'w:cr') {
      currentParagraph += '\n';
      continue;
    }

    if (tagName === 'w:tr') {
      if (!isClosing) {
        inTableRow = true;
        cellCountInRow = 0;
      } else {
        inTableRow = false;
        flushParagraph();
      }
      continue;
    }

    if (tagName === 'w:tc' && !isClosing && inTableRow) {
      if (cellCountInRow > 0 && currentParagraph.trim()) {
        currentParagraph += ' | ';
      }
      cellCountInRow += 1;
      continue;
    }

    if (tagName === 'w:p' && isClosing) {
      if (inTableRow) {
        if (currentParagraph && !currentParagraph.endsWith(' ')) {
          currentParagraph += ' ';
        }
      } else {
        flushParagraph();
      }
    }
  }

  flushPage();
  return { pages };
}

/**
 * If a .docx has no embedded Word page break markers (common for generated files),
 * splits long text cleanly into ~2200-character logical sections along paragraph boundaries.
 */
function splitLongTextIntoSections(text: string, maxCharsPerSection = 2200): string[] {
  if (text.length <= maxCharsPerSection) {
    return [text];
  }

  const paragraphs = text.split(/\n+/).filter((p) => p.trim().length > 0);
  const sections: string[] = [];
  let buffer: string[] = [];
  let bufferLen = 0;

  for (const para of paragraphs) {
    if (bufferLen > 0 && bufferLen + para.length + 1 > maxCharsPerSection) {
      sections.push(buffer.join('\n'));
      buffer = [para];
      bufferLen = para.length;
    } else {
      buffer.push(para);
      bufferLen += para.length + 1;
    }
  }

  if (buffer.length > 0) {
    sections.push(buffer.join('\n'));
  }

  return sections;
}

export async function inspectDocxDocument(
  buffer: ArrayBuffer,
  signal?: AbortSignal,
): Promise<InspectedDocxResult> {
  if (signal?.aborted) {
    throw new DOMException('Processing was cancelled.', 'AbortError');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error(
      'Unable to read this Word file. Ensure it is a valid .docx document (legacy binary .doc files must be saved as .docx or PDF).',
    );
  }

  const documentEntry = zip.file('word/document.xml');
  if (!documentEntry) {
    throw new Error('Invalid .docx archive: missing word/document.xml.');
  }

  const documentXml = await documentEntry.async('string');
  if (signal?.aborted) {
    throw new DOMException('Processing was cancelled.', 'AbortError');
  }

  // Extract optional headers/footers (often contain course codes or due dates)
  const headerTexts: string[] = [];
  const headerFiles = Object.keys(zip.files)
    .filter((name) => /^word\/(header|footer)\d+\.xml$/i.test(name))
    .sort();

  for (const fileName of headerFiles) {
    const entry = zip.file(fileName);
    if (!entry) continue;
    const xml = await entry.async('string');
    const parsed = parseWordXmlToPages(xml);
    const joined = parsed.pages.join('\n').trim();
    if (joined && !headerTexts.includes(joined)) {
      headerTexts.push(joined);
    }
  }

  const parsedDoc = parseWordXmlToPages(documentXml);
  let rawPages = parsedDoc.pages;

  if (rawPages.length === 1 && rawPages[0].length > 2600) {
    rawPages = splitLongTextIntoSections(rawPages[0]);
  }

  if (rawPages.length === 0 && headerTexts.length === 0) {
    throw new Error('No readable text could be extracted from this Word document.');
  }

  if (rawPages.length === 0 && headerTexts.length > 0) {
    rawPages = [headerTexts.join('\n')];
  }

  const pages: InspectedPage[] = rawPages.map((text, idx) => {
    const singleLine = text.replace(/\s+/g, ' ').trim();
    return {
      pageNumber: idx + 1,
      text,
      preview:
        singleLine.length > 110 ? `${singleLine.slice(0, 107)}...` : singleLine,
      charCount: text.length,
    };
  });

  return {
    pageCount: pages.length,
    pages,
    headerText: headerTexts.join('\n'),
  };
}

export function extractDocxSelectedSections(
  inspected: InspectedDocxResult,
  selectedPages: number[],
): string {
  const picked = new Set(selectedPages);
  const chosen = inspected.pages.filter((p) => picked.has(p.pageNumber));
  if (chosen.length === 0) {
    throw new Error('Select at least one section or page from the Word document.');
  }

  const blocks: string[] = [];
  if (inspected.headerText) {
    blocks.push(`--- Header / Footer ---\n${inspected.headerText}`);
  }
  for (const page of chosen) {
    blocks.push(`--- Section ${page.pageNumber} ---\n${page.text}`);
  }
  return blocks.join('\n\n').trim();
}
