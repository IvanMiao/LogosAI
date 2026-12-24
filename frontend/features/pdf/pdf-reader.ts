import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { cleanMargins, pageLines, type Line } from './pdf-layout';
import { buildSections, type Bookmark, type PdfBook } from './pdf-sections';

GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfReadProgress {
  label: string;
  current?: number;
  total?: number;
}

interface OutlineItem {
  title: string;
  dest: unknown;
  items: unknown[];
}

function isOutlineItem(value: unknown): value is OutlineItem {
  return value !== null && typeof value === 'object' && 'title' in value && typeof value.title === 'string'
    && 'dest' in value && 'items' in value && Array.isArray(value.items);
}

async function resolvePageNumber(doc: PDFDocumentProxy, ref: unknown): Promise<number | undefined> {
  if (typeof ref === 'number') return ref + 1;
  if (ref && typeof ref === 'object' && 'num' in ref && 'gen' in ref) {
    return 1 + await doc.getPageIndex({ num: Number(ref.num), gen: Number(ref.gen) });
  }
  return undefined;
}

async function destination(doc: PDFDocumentProxy, item: OutlineItem, level: number): Promise<Bookmark | undefined> {
  const dest: unknown = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest;
  if (!Array.isArray(dest)) return undefined;
  const page = await resolvePageNumber(doc, dest[0]);
  if (page === undefined) return undefined;
  const y = typeof dest[3] === 'number' ? dest[3] : undefined;
  return { title: item.title.trim(), page, level, y };
}

async function bookmarks(doc: PDFDocumentProxy, signal: AbortSignal): Promise<Bookmark[]> {
  const outline = await doc.getOutline().catch(() => null);
  const stack: { item: OutlineItem; level: number }[] = (outline ?? []).map((item) => ({ item, level: 0 })).reverse();
  const result: Bookmark[] = [];
  let visited = 0;
  while (stack.length && visited++ < 2500) {
    signal.throwIfAborted();
    const next = stack.pop();
    if (!next) break;
    const { item, level } = next;
    const entry = await destination(doc, item, level).catch(() => undefined);
    if (entry?.title) result.push(entry);
    const children = item.items.filter(isOutlineItem);
    for (const child of children.slice().reverse()) stack.push({ item: child, level: level + 1 });
  }
  return result;
}

export class PdfError extends Error {}

async function extractPageLines(doc: PDFDocumentProxy, pageNumber: number): Promise<Line[]> {
  const page = await doc.getPage(pageNumber);
  const { items } = await page.getTextContent();
  if (items.length > 100_000) throw new PdfError('Page too complex to extract. Try a simpler PDF.');
  const lines = pageLines(
    items.filter((item) => 'str' in item),
    pageNumber,
    page.getViewport({ scale: 1 }).height,
  );
  page.cleanup();
  return lines;
}

async function extract(
  doc: PDFDocumentProxy,
  signal: AbortSignal,
  progress: (value: PdfReadProgress) => void,
): Promise<PdfBook> {
  if (doc.numPages > 800) throw new PdfError('Choose a PDF with 800 pages or fewer.');
  const raw: Line[][] = [];
  let characters = 0;
  let lineCount = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    signal.throwIfAborted();
    progress({ label: 'Reading PDF…', current: n, total: doc.numPages });
    const lines = await extractPageLines(doc, n);
    lineCount += lines.length;
    raw.push(lines);
    for (const line of lines) characters += line.text.length;
    if (characters > 4_000_000 || lineCount > 150_000) {
      throw new PdfError('Too much text to process. Split this PDF into smaller files.');
    }
  }
  const pages = cleanMargins(raw);
  if (!pages.some((page) => page.some((line) => /[\p{L}\p{N}]/u.test(line.text)))) {
    throw new PdfError('No readable text found. Scanned PDFs need OCR, which is not supported yet.');
  }
  progress({ label: 'Finding chapters…', current: doc.numPages, total: doc.numPages });
  return buildSections(pages, await bookmarks(doc, signal), raw);
}

export async function readPdf(
  file: File,
  signal: AbortSignal,
  progress: (value: PdfReadProgress) => void,
): Promise<PdfBook> {
  if (file.size > 20_000_000) throw new PdfError('Choose a PDF up to 20 MB.');
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const task = getDocument({ data, verbosity: 0 });
  const cancel = () => { task.destroy().catch(() => undefined); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    return await extract(await task.promise, signal, progress);
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new PdfError('Unlock this PDF before importing it.');
    }
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
    if (!signal.aborted) await task.destroy();
  }
}
