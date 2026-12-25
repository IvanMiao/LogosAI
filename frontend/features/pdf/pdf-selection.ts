import { paragraphs, type Line } from './pdf-layout';
import type { PdfBook } from './pdf-sections';

export interface PdfImport {
  title: string;
  text: string;
  pages: string;
}

export const CLOSE_LIMIT = 'Close Reading supports up to 15,000 characters and 60 paragraphs. Import a smaller range for Close Reading.';

export function exceedsCloseLimit(text: string, count: number): boolean {
  return text.length > 15_000 || count > 60;
}

export function parsePages(value: string, total: number): Set<number> | null {
  const pages = new Set<number>();
  if (value.length > 3200) return null;
  for (const part of value.split(',')) {
    const match = /^\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*$/.exec(part);
    if (!match) return null;
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || end < start || end > total) return null;
    for (let i = start; i <= end; i++) pages.add(i);
  }
  return pages;
}

export function pageLabel(numbers: Set<number>): string {
  const sorted = [...numbers].sort((a, b) => a - b);
  const ranges: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (sorted[i + 1] === sorted[i] + 1) i++;
    ranges.push(start === sorted[i] ? String(start) : `${start}-${sorted[i]}`);
  }
  return ranges.join(', ');
}

function chapterLines(book: PdfBook, selected: Set<number>): Line[] {
  const ends = new Map(book.sections.map((section) => [section.start, section.end]));
  let end = 0;
  return book.lines.filter((_, index) => {
    if (selected.has(index)) {
      end = Math.max(end, ends.get(index) ?? 0);
    }
    return index < end;
  });
}

// Only suggest whole pages that are fully contained in the selected chapters.
function suggestPages(book: PdfBook, lines: Line[], headings: Set<Line>): string {
  const selected = new Set(lines);
  const partial = new Set(book.lines.filter((line) => !selected.has(line)).map((line) => line.page));
  const candidates: Line[] = [];
  const pages = new Set<number>();
  let size = 0;
  let suggestion = '';
  for (const [index, line] of lines.entries()) {
    if (partial.has(line.page)) continue;
    size += line.text.length;
    if (size - candidates.length > 15_000) break;
    candidates.push(line);
    if (lines[index + 1]?.page === line.page) continue;
    const blocks = paragraphs(candidates, headings);
    if (exceedsCloseLimit(blocks.join('\n\n'), blocks.length)) break;
    pages.add(line.page);
    suggestion = pageLabel(pages);
    if (pages.size >= 12) break;
  }
  return suggestion;
}

export interface PreviewPart {
  pages: number[];
  text?: string;
}

// Split at gaps only. Paragraphs can still wrap across consecutive pages.
function previewParts(lines: Line[], headings: Set<Line>, missing: number[]): PreviewPart[] {
  const parts: PreviewPart[] = [];
  let start = 0;
  function flush(end: number) {
    if (end === start) return;
    const group = lines.slice(start, end);
    const pages = [...new Set(group.map((line) => line.page))];
    parts.push({ pages, text: paragraphs(group, headings).join('\n\n') });
    start = end;
  }
  let index = 0;
  for (const page of missing) {
    while (index < lines.length && lines[index].page < page) index++;
    flush(index);
    const previous = parts[parts.length - 1];
    if (previous && !previous.text) previous.pages.push(page);
    else parts.push({ pages: [page] });
  }
  flush(lines.length);
  return parts;
}

export type PdfPreviewResult =
  | { error: string; missing?: number[]; suggestion?: string; text?: never; pages?: never }
  | { error?: never; suggestion: string; text: string; pages: string; skipped: string; count: number; missing: number[]; pageCount: number; pageNumbers: number[]; parts: PreviewPart[] };

export function selectPdf(book: PdfBook, scope: string | Set<number>): PdfPreviewResult {
  const requested = typeof scope === 'string' ? parsePages(scope, book.pageCount) : undefined;
  if (requested === null) return { error: 'Enter valid PDF pages in order within each range.' };
  const lines = typeof scope === 'string'
    ? book.lines.filter((line) => requested?.has(line.page))
    : chapterLines(book, scope);
  const range = typeof scope === 'string' ? requested : selectedPages(book, scope);
  return previewLines(book, lines, range);
}

export function fitsWholeBookInCloseReading(book: PdfBook): boolean {
  const whole = selectPdf(book, `1-${book.pageCount}`);
  return whole.error === undefined && !exceedsCloseLimit(whole.text, whole.count);
}

function selectedPages(book: PdfBook, scope: Set<number>): Set<number> {
  const pages = new Set<number>();
  for (const section of book.sections) {
    if (!scope.has(section.start)) continue;
    for (let n = section.page; n <= section.lastPage; n++) pages.add(n);
  }
  return pages;
}

function previewLines(book: PdfBook, lines: Line[], requested?: Set<number>): PdfPreviewResult {
  const pages = new Set(lines.map((line) => line.page));
  const missing = [...(requested ?? [])].filter((page) => !pages.has(page)).sort((a, b) => a - b);
  if (!pages.size) return { missing, error: 'No reliable text on these pages. OCR is not supported yet.' };
  const headings = new Set(book.sections.map((section) => book.lines[section.start]));
  const tooLarge = (): PdfPreviewResult => ({
    missing, error: 'Over 50,000 characters. Select fewer pages or chapters.',
    suggestion: suggestPages(book, lines, headings),
  });
  // Each line break can remove at most one discretionary hyphen.
  if (lines.reduce((sum, line) => sum + line.text.length, 0) - lines.length > 50_000) {
    return tooLarge();
  }
  const blocks = paragraphs(lines, headings);
  const text = blocks.join('\n\n');
  if (text.length > 50_000) return tooLarge();
  const parts = missing.length ? previewParts(lines, headings, missing) : [];
  const suggestion = exceedsCloseLimit(text, blocks.length) ? suggestPages(book, lines, headings) : '';
  return {
    suggestion, text, count: blocks.length, pages: pageLabel(pages), pageCount: pages.size, pageNumbers: [...pages],
    skipped: pageLabel(new Set(missing)), missing, parts,
  };
}
