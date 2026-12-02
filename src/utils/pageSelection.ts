/**
 * Parses a human-friendly page range string (e.g. "1, 3-5, 8")
 * into sorted, deduplicated 1-based page numbers within [1, totalPages].
 */
export function parsePageSelectionInput(
  input: string,
  totalPages: number,
): number[] {
  if (totalPages <= 0) return [];
  const selected = new Set<number>();
  const parts = input
    .split(/[,\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Number(rangeMatch[1]));
      const end = Math.min(totalPages, Number(rangeMatch[2]));
      const low = Math.min(start, end);
      const high = Math.max(start, end);
      for (let p = low; p <= high; p++) {
        if (p >= 1 && p <= totalPages) {
          selected.add(p);
        }
      }
      continue;
    }

    if (/^\d+$/.test(part)) {
      const page = Number(part);
      if (page >= 1 && page <= totalPages) {
        selected.add(page);
      }
    }
  }

  return Array.from(selected).sort((a, b) => a - b);
}

/**
 * Formats an array of 1-based page numbers into compact ranges (e.g. "1-3, 5").
 */
export function formatPageSelectionRange(pages: number[]): string {
  const sorted = Array.from(new Set(pages))
    .filter((p) => Number.isInteger(p) && p >= 1)
    .sort((a, b) => a - b);

  if (sorted.length === 0) return '';

  const ranges: string[] = [];
  let rangeStart = sorted[0];
  let rangePrev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    if (current === rangePrev + 1) {
      rangePrev = current;
    } else {
      ranges.push(
        rangeStart === rangePrev ? `${rangeStart}` : `${rangeStart}-${rangePrev}`,
      );
      rangeStart = current;
      rangePrev = current;
    }
  }

  ranges.push(
    rangeStart === rangePrev ? `${rangeStart}` : `${rangeStart}-${rangePrev}`,
  );
  return ranges.join(', ');
}
