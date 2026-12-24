import type { TextItem } from 'pdfjs-dist/types/src/display/api';

export interface Line {
  text: string;
  page: number;
  x: number;
  y: number;
  right: number;
  size: number;
  font: string;
  edge: boolean;
}

export function pageLines(items: TextItem[], page: number, height: number): Line[] {
  const lines: Line[] = [];
  let baseline = 0;
  for (const item of items) {
    const text = item.str.replace(/\s+/gu, ' ');
    if (!text.trim()) continue;
    const x = Number(item.transform[4]);
    const y = Number(item.transform[5]);
    const size = item.height || 10;
    const last = lines[lines.length - 1];
    const aligned = Math.abs(baseline - y) < size * 0.35;
    baseline = y;
    if (last && aligned && x >= last.x - 1) {
      const space = x - last.right > size * 0.15 ? ' ' : '';
      last.text += space + text;
      last.right = x + item.width;
      continue;
    }
    lines.push({
      text,
      x,
      y,
      size,
      right: x + item.width,
      page,
      font: item.fontName,
      edge: y < height * 0.12 || y > height * 0.88,
    });
  }
  for (const line of lines) line.text = line.text.trim().replace(/ +/g, ' ');
  return lines;
}

export function mostCommon(numbers: number[], minimum = 1): number | undefined {
  const counts = new Map<number, number>();
  for (const number of numbers) counts.set(number, (counts.get(number) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).find(([, count]) => count >= minimum)?.[0];
}

function marginKey(line: Line): string {
  return line.text.replace(/^\d+\s+|\s+\d+$/g, '').toLowerCase();
}

export function cleanMargins(pages: Line[][]): Line[][] {
  const counts = new Map<string, number>();
  for (const page of pages) {
    const keys = new Set(page.filter((line) => line.edge).map(marginKey));
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return pages.map((page) => page.filter((line) => {
    if (!line.edge) return true;
    if (/^(?:[-–—]?\s*\d{1,4}\s*[-–—]?|page \d+(?: of \d+)?)$/i.test(line.text)) return false;
    return (counts.get(marginKey(line)) ?? 0) < 3;
  }));
}

export function joinWrapped(left: string, right: string): string {
  if (/\p{L}\u00ad$/u.test(left) || (/\p{Ll}{2}-$/u.test(left) && /^\p{Ll}/u.test(right))) {
    return left.slice(0, -1) + right;
  }
  const compact = /[\p{Script=Han}，。！？、：；]$/u.test(left) && /^\p{Script=Han}/u.test(right);
  return left + (compact ? '' : ' ') + right;
}

function beginsParagraph(previous: Line, current: Line, margin: number): boolean {
  if (/^(?:[•▪●–—]|\d+[.)])\s/u.test(current.text)) return true;
  if (previous.page !== current.page) {
    return current.page !== previous.page + 1 || /[.!?。！？»”]$/.test(previous.text);
  }
  const gap = previous.y - current.y;
  if (gap > current.size * 1.65 || gap < 0) return true;
  if (current.x - margin > current.size * 0.7 && previous.x < current.x - current.size * 0.6) return true;
  return Math.abs(previous.size - current.size) > current.size * 0.18;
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
