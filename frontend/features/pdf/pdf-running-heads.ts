import { cleanMargins, type Line } from './pdf-layout';
import type { Bookmark } from './pdf-sections';

function key(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}]/gu, '').replace(/(.)\1+/gu, '$1');
}

function runningHead(page: Line[]): Line | undefined {
  const top = page.reduce<Line | undefined>((best, line) => (!best || line.y > best.y ? line : best), undefined);
  if (!top?.edge || top.text.length > 100) return undefined;
  const next = page.find((line) => line !== top && line.y < top.y);
  if (!next || top.y - next.y < 2 * top.size) return undefined;
  return top;
}

function hasNumberPrefix(page: Line[]): boolean {
  return Boolean(page[0]?.edge && page[0].text.length <= 3);
}

function headingBlock(page: Line[]) {
  // A chapter number may occupy its own line and may itself be misread.
  const offset = hasNumberPrefix(page) ? 1 : 0;
  const gap = page.slice(0, 5).findIndex((line, index) => {
    const next = page[index + 1];
    return index >= offset && Boolean(next) && line.y - next.y > Math.max(line.size, next.size) * 3.5;
  });
  if (gap < 0) return undefined;
  const block = page.slice(offset, gap + 1);
  if (block.length === 1 && block[0].edge && /^\d+\s/.test(block[0].text)) return undefined;
  const first = block[0];
  const title = block.map((line) => line.text).join(' ');
  if (title.length > 120 || key(title).length < 5) return undefined;
  const centered = block.every((line) => Math.abs(line.x + line.right - first.x - first.right) < first.size * 2);
  if (centered) return { title, first, body: page.slice(gap + 1) };
  return undefined;
}

function corroborate(title: string, heads: (Line | undefined)[]): string | undefined {
  const target = key(title);
  for (const head of heads) {
    if (!head) continue;
    const label = head.text.replace(/^\d+\s+|\s+\d+$/g, '');
    const candidate = key(label);
    if (candidate === target) return label.length < title.length ? label : title;
    if (candidate.length >= 8 && (target.startsWith(candidate) || candidate.startsWith(target))) return title;
  }
  return undefined;
}

function cleanReferences(page: Line[]): Line[] {
  // Narrow illustration references may be separate lines or joined to the right margin.
  return page
    .filter((line) => !/^(?:ill?\.\s*\d{0,3}|et\s+\d{1,3})$/iu.test(line.text))
    .map((line) => ({ ...line, text: line.text.replace(/\s+(?:ill?|it|àn)\.\s*\d{1,3}$/iu, '') }));
}

function openings(pages: Line[][], heads: (Line | undefined)[]) {
  const entries = new Map<number, { title: string; lines: Line[] }>();
  for (const [index, page] of pages.entries()) {
    const block = headingBlock(page);
    if (!block) continue;
    const title = corroborate(block.title, heads.slice(index + 1, index + 10));
    if (title) entries.set(index, { title, lines: [{ ...block.first, text: title }, ...block.body] });
  }
  return entries;
}

function words(page: Line[]): string[] {
  return page.flatMap((line) => line.text.toLowerCase().match(/\p{Script=Latin}{2,}/gu) ?? []);
}

// Bleed-through on blank versos can produce hundreds of arbitrary OCR tokens.
// Require both poor vocabulary overlap and a chapter boundary or irregular type.
function unreliable(lines: Line[], tokens: string[], counts: Map<string, number>, beforeChapter: boolean): boolean {
  if (beforeChapter && tokens.length < 5 && lines.every((line) => line.size < 6)) return true;
  if (tokens.length < 30) return false;
  const varied = new Set(lines.map((line) => Math.round(line.size))).size > 5;
  const familiar = tokens.filter((token) => (counts.get(token) ?? 0) >= 3).length;
  return (beforeChapter || varied) && familiar < tokens.length * 0.58;
}

function noisyPages(pages: Line[][], starts: Set<number>): Set<number> {
  if (pages.length < 20) return new Set<number>();
  const vocabulary = pages.map(words);
  const counts = new Map<string, number>();
  for (const tokens of vocabulary) {
    for (const token of new Set(tokens)) counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  const rejected = new Set<number>();
  // Avoid judging a multilingual or highly technical book by sparse vocabulary.
  const consistent = vocabulary.filter((tokens) => (
    tokens.filter((token) => (counts.get(token) ?? 0) >= 3).length > tokens.length * 0.65
  ));
  if (consistent.length < pages.length / 2) return rejected;
  for (const [index, tokens] of vocabulary.entries()) {
    const lines = pages[index];
    if (!lines.length || starts.has(index)) continue;
    if (unreliable(lines, tokens, counts, starts.has(index + 1))) rejected.add(index);
  }
  return rejected;
}

function headerLabels(heads: (Line | undefined)[]): Set<string> {
  const labels = new Set<string>();
  for (const head of heads) {
    if (head && /(?:^\d+\s|\s\d+$)/.test(head.text)) labels.add(key(head.text));
  }
  return labels;
}

function isRunningLabel(text: string, labels: Set<string>): boolean {
  if (/(?:^\d+\s|\s\d+$)/.test(text)) return true;
  // A misread folio can be a short alphabetic fragment at either end.
  return labels.has(key(text))
    || labels.has(key(text.replace(/^\S{1,4}\s+/, '')))
    || labels.has(key(text.replace(/\s+\S{1,4}$/, '')));
}

export function runningChapters(raw: Line[][]) {
  const heads = raw.map(runningHead);
  const starts = openings(raw, heads);
  if (starts.size < 3) return undefined;
  const labels = headerLabels(heads);
  const rejected = noisyPages(raw, new Set(starts.keys()));
  const entries: Bookmark[] = [];
  const pages = raw.map((page, index) => {
    const opening = starts.get(index);
    if (opening) {
      entries.push({ title: opening.title, page: index + 1, level: 0 });
      return cleanReferences(opening.lines);
    }
    if (rejected.has(index)) return [];
    const head = heads[index];
    if (!head || !isRunningLabel(head.text, labels)) {
      return cleanReferences(page);
    }
    return cleanReferences(page.filter((line) => line !== head));
  });
  const last = entries[entries.length - 1];
  if (last && key(last.title) === 'index') {
    const end = heads.map((line) => key(line?.text ?? '')).lastIndexOf('index');
    if (end >= last.page) last.untilPage = end + 1;
  }
  return { entries, pages: cleanMargins(pages), rejected: [...rejected].map((index) => index + 1) };
}
