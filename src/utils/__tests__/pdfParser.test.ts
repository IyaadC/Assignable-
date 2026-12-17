import { describe, expect, it, vi } from 'vitest';

const getDocumentMock = vi.fn((src: { data?: Uint8Array }) => {
  const passed = src.data;
  if (!passed || passed.byteLength === 0) {
    return {
      promise: Promise.reject(
        new Error('The PDF file is empty, i.e. its size is zero bytes.'),
      ),
    };
  }

  // Simulate pdfjs-dist Web Worker transferring and detaching `data.buffer`
  structuredClone(passed, { transfer: [passed.buffer] });

  return {
    promise: Promise.resolve({
      numPages: 2,
      getPage: async (pageNum: number) => ({
        getTextContent: async () => ({
          items: [
            {
              str: `Assignment prompt page ${pageNum} full instructions for submission due Friday.`,
              hasEOL: true,
            },
          ],
        }),
      }),
      destroy: async () => {},
    }),
  };
});

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: getDocumentMock,
}));

describe('pdfParser ArrayBuffer safety across multi-stage page selection', () => {
  it('preserves caller ArrayBuffer across inspectPdfDocument and extractPdfSelectedPages', async () => {
    const { extractPdfSelectedPages, inspectPdfDocument } = await import(
      '../pdfParser'
    );

    const fakePdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj');
    const sourceBuffer = fakePdfBytes.buffer.slice(0);
    const originalByteLength = sourceBuffer.byteLength;

    const inspected = await inspectPdfDocument(sourceBuffer);
    expect(inspected.pageCount).toBe(2);
    expect(sourceBuffer.byteLength).toBe(originalByteLength);

    const extracted = await extractPdfSelectedPages(sourceBuffer, [2]);
    expect(extracted.pageCount).toBe(1);
    expect(extracted.text).toContain('Assignment prompt page 2');
    expect(sourceBuffer.byteLength).toBe(originalByteLength);
    expect(getDocumentMock).toHaveBeenCalledTimes(2);
  });
});
