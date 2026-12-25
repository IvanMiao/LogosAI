import type { PageViewport } from 'pdfjs-dist/types/src/display/page_viewport';
import { columnOrder } from './pdf-columns';
import type { Fragment } from './pdf-structure';

export interface Line {
  text: string;
  page: number;
  x: number;
  y: number;
  right: number;
  size: number;
  font: string;
  edge: boolean;
  pageHeight?: number;
  artifact?: boolean;
  block?: number;
  role?: string;
}

interface Run extends Line {
  order?: number;
  eol: boolean;
  direction: string;
}

function place(fragment: Fragment, page: number, viewport: PageViewport): Run {
  const { item, position } = fragment;
  const point = viewport.convertToViewportPoint(Number(item.transform[4]), Number(item.transform[5])).map(Number);
  const [x, top] = point;
  const y = viewport.height - top;
  return {
    text: item.str.replace(/\s+/gu, ' '),
    page, x, y,
    right: x + item.width * viewport.userUnit,
    size: (item.height || 10) * viewport.userUnit,
    font: item.fontName,
    edge: y < viewport.height * 0.12 || y > viewport.height * 0.88,
    pageHeight: viewport.height,
    artifact: fragment.artifact,
    direction: item.dir,
    eol: item.hasEOL,
    ...position,
  };
}

function aligned(a: Line, b: Line): boolean {
  const size = Math.max(a.size, b.size);
  // Footnote markers can be raised by half an em relative to the main baseline.
  const tolerance = Math.min(a.size, b.size) < size * 0.8 ? 0.6 : 0.35;
  return Math.abs(a.y - b.y) < size * tolerance;
}

function joinable(a: Run, b: Run): boolean {
  const gap = b.x - a.right;
  return !a.eol && aligned(a, b) && a.block === b.block && Boolean(a.artifact) === Boolean(b.artifact)
    && gap >= -a.size * 0.3 && gap < Math.max(a.size, b.size) * 0.85;
}

function collapse(runs: Run[]): Run[] {
  const result: Run[] = [];
  for (const run of runs) {
    const last = result[result.length - 1];
    if (!last || !joinable(last, run)) {
      result.push({ ...run });
      continue;
    }
    const space = run.x - last.right > run.size * 0.15 ? ' ' : '';
    last.text += space + run.text;
    last.right = run.right;
    last.eol = run.eol;
  }
  for (const line of result) line.text = line.text.trim().replace(/ +/g, ' ');
  return result;
}

function visualRows(runs: Run[]): Line[] {
  runs.sort((a, b) => b.y - a.y);
  const lines: Line[] = [];
  for (let i = 0; i < runs.length;) {
    const first = runs[i];
    let end = i + 1;
    while (end < runs.length && aligned(first, runs[end])) end++;
    const row = runs.slice(i, end).sort((a, b) => a.x - b.x);
    for (const part of collapse(row)) {
      part.y = row[0].y;
      lines.push(part);
    }
    i = end;
  }
  return lines;
}

export function pageLines(fragments: Fragment[], page: number, viewport: PageViewport): Line[] {
  const runs = fragments.map((fragment) => place(fragment, page, viewport));
  if (runs.some((run) => run.order !== undefined)) {
    runs.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
    return collapse(runs);
  }
  // Geometric left-to-right sorting is not safe for vertical or bidi scripts.
  if (runs.some((run) => run.direction !== 'ltr')) return collapse(runs);
  return columnOrder(visualRows(runs), viewport.width);
}

export function mostCommon(numbers: number[], minimum = 1): number | undefined {
  const counts = new Map<number, number>();
  for (const number of numbers) counts.set(number, (counts.get(number) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).find(([, count]) => count >= minimum)?.[0];
}

export function joinWrapped(left: string, right: string): string {
  if (/\p{L}\u00ad$/u.test(left) || (/\p{Ll}{2}-$/u.test(left) && /^\p{Ll}/u.test(right))) {
    return left.slice(0, -1) + right;
  }
  const compact = /[\p{Script=Han}，。！？、：；]$/u.test(left) && /^\p{Script=Han}/u.test(right);
  return left + (compact ? '' : ' ') + right;
}

function startsVisualParagraph(previous: Line, current: Line, margin: number): boolean {
  const gap = previous.y - current.y;
  if (gap > current.size * 1.65 || gap < 0) return true;
  if (current.x - margin > current.size * 0.7 && previous.x < current.x - current.size * 0.6) return true;
  return Math.abs(previous.size - current.size) > current.size * 0.18;
}

function beginsParagraph(previous: Line, current: Line, margin: number): boolean {
  if (/^(?:[•▪●–—]|\d+[.)])\s/u.test(current.text)) return true;
  if (previous.page !== current.page) {
    return current.page !== previous.page + 1 || /[.!?。！？»”]$/.test(previous.text);
  }
  if (previous.block !== undefined && current.block !== undefined) return current.block !== previous.block;
  return startsVisualParagraph(previous, current, margin);
}

export function paragraphs(lines: Line[], headings: Set<Line>): string[] {
  const margins = new Map<number, number>();
  for (const line of lines) margins.set(line.page, Math.min(margins.get(line.page) ?? Infinity, line.x));
  const result: string[] = [];
  let previous: Line | undefined;
  for (const line of lines) {
    const separate = !previous || headings.has(previous) || headings.has(line)
      || beginsParagraph(previous, line, margins.get(line.page) ?? 0);
    if (separate) result.push(line.text);
    else result[result.length - 1] = joinWrapped(result[result.length - 1], line.text);
    previous = line;
  }
  return result;
}
