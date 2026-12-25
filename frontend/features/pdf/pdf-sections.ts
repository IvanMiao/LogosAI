import { runningChapters } from './pdf-running-heads';
import { joinWrapped, mostCommon, type Line } from './pdf-layout';

export interface Bookmark {
  title: string;
  page: number;
  level: number;
  y?: number;
  untilPage?: number;
}

export interface Section extends Bookmark {
  start: number;
  end: number;
  lastPage: number;
  inferred: boolean;
}

const chapter = /^(?:(?:chapter|chapitre|part|partie|book|livre)\s+(?:\d+|[ivxlcdm]+\b|premier|one\b|two\b)|第[零一二三四五六七八九十百千〇\d]+[章节篇部卷])/iu;
const contents = /^(?:table (?:of contents|des matières)|contents|sommaire|目\s*录)$/iu;

function normalized(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function printEntries(page: Line[], offset: number): Bookmark[] {
  const entries: Bookmark[] = [];
  let prefix = '';
  for (const line of page) {
    if (line.text.length > 300) continue;
    const row = line.text.replace(/(?:\d ){1,3}\d$/, (digits) => digits.replace(/ /g, ''));
    const match = /^(.+?)(?:\s+|[.…]{2,})\s*(\d{1,4})$/u.exec(row);
    if (!match) {
      prefix = line.text.endsWith('-') || chapter.test(line.text) ? line.text : '';
      continue;
    }
    const title = (prefix ? joinWrapped(prefix, match[1]) : match[1]).replace(/[.… ]+$/, '');
    prefix = '';
    if (title.length < 2) continue;
    entries.push({
      title,
      level: chapter.test(title) || /^chapitre\D?\d/i.test(title) ? 0 : 1,
      page: Number(match[2]) + offset,
    });
  }
  return entries;
}

function printContents(pages: Line[][]): Bookmark[] {
  const index = pages.findIndex((page) => page.some((line) => contents.test(line.text)));
  if (index < 0) return [];
  const offsets = pages
    .flat()
    .filter((line) => line.edge && /^\d+$/.test(line.text))
    .map((line) => line.page - Number(line.text));
  const offset = mostCommon(offsets, 3) ?? 0;
  const entries: Bookmark[] = [];
  for (const page of pages.slice(index, index + 12)) {
    const candidates = printEntries(page, offset);
    if (candidates.length < 3) break;
    entries.push(...candidates);
  }
  let last = 0;
  return entries.filter((entry) => {
    if (entry.page < Math.max(1, last) || entry.page > pages.length) return false;
    last = entry.page;
    return true;
  });
}

function isSubtitle(line: Line, previous: Line | undefined, body: number, font?: string): boolean {
  const spaced = previous?.page !== line.page || previous.y - line.y > body * 1.65;
  const numbered = /^(?:\d+\.\d+|\d+\.|[IVXLCDM]+\.)\s+\p{Lu}/u.test(line.text);
  return spaced && (line.size >= body * 1.16 || (numbered && line.font !== font));
}

function fallbackOutline(pages: Line[][], raw: Line[][]): Bookmark[] {
  const entries: Bookmark[] = [];
  for (const page of pages) {
    let lastBlock: number | undefined;
    for (const line of page) {
      if (!line.role || !/^H[1-6]?$/.test(line.role)) continue;
      if (line.block !== undefined && line.block === lastBlock) {
        const previous = entries[entries.length - 1];
        previous.title = joinWrapped(previous.title, line.text);
        continue;
      }
      lastBlock = line.block;
      const level = Number(line.role[1] ?? 1) - 1;
      entries.push({ title: line.text, page: line.page, y: line.y, level });
    }
  }
  return entries.length ? entries : printContents(raw);
}

function inferHeadings(lines: Line[]): Bookmark[] {
  const body = mostCommon(lines.map((line) => Math.round(line.size))) ?? 12;
  const font = lines.find((line) => Math.round(line.size) === body)?.font;
  const entries: Bookmark[] = [];
  for (const [index, line] of lines.entries()) {
    if (line.text.length > 110 || !/\p{L}/u.test(line.text)) continue;
    const major = chapter.test(line.text) || line.size >= body * 1.45;
    if (major || isSubtitle(line, lines[index - 1], body, font)) {
      entries.push({ page: line.page, y: line.y, title: line.text, level: major ? 0 : 1 });
    }
  }
  return entries;
}

function locate(entry: Bookmark, lines: Line[], first: number): number {
  const title = normalized(entry.title);
  for (let i = first; lines[i]?.page === entry.page; i++) {
    if (normalized(lines[i].text) === title) return i;
  }
  if (entry.y !== undefined) {
    for (let i = first; lines[i]?.page === entry.page; i++) {
      if (lines[i].y <= entry.y + 2) return i;
    }
  }
  return first;
}

// Outline destinations often stop at chapters. Only add numbered, larger
// subheadings, keeping the original outline hierarchy intact.
function addSubheadings(lines: Line[], positions: Map<number, Section>): void {
  const size = mostCommon(lines.map((line) => Math.round(line.size))) ?? 12;
  let parent: Section | undefined;
  for (const [start, line] of lines.entries()) {
    if (positions.size >= 2500) return;
    const known = positions.get(start);
    if (known) {
      parent = known;
      continue;
    }
    if (!parent || line.size < size * 1.15 || line.text.length > 110) continue;
    if (!/^(?:\d+(?:\.\d+)*\.?\s+\p{L}|第[一二三四五六七八九十百\d]+节)/u.test(line.text)) continue;
    positions.set(start, {
      start,
      page: line.page,
      title: line.text,
      level: parent.level + 1,
      end: lines.length,
      lastPage: lines[lines.length - 1].page,
      inferred: true,
    });
  }
}

export function buildSections(pages: Line[][], bookmarks: Bookmark[], raw: Line[][]) {
  const known = bookmarks.length ? bookmarks : fallbackOutline(pages, raw);
  const running = known.length ? undefined : runningChapters(raw);
  const lines = (running?.pages ?? pages).flat();
  const entries = known.length ? known : (running?.entries ?? inferHeadings(lines));
  const sections = positionSections(entries, lines, bookmarks.length > 0);
  return {
    sections,
    lines,
    pageCount: pages.length,
    inferred: !bookmarks.length,
    rejected: running?.rejected ?? [],
  };
}

function positionSections(entries: Bookmark[], lines: Line[], embedded: boolean): Section[] {
  if (entries.length > 2500) return [];
  const starts = new Map<number, number>();
  lines.forEach((line, index) => {
    if (!starts.has(line.page)) starts.set(line.page, index);
  });
  const byPosition = new Map<number, Section>();
  for (const entry of entries) {
    const first = starts.get(entry.page);
    if (first === undefined) continue;
    const start = locate(entry, lines, first);
    if (!byPosition.has(start)) {
      byPosition.set(start, {
        ...entry,
        inferred: !embedded,
        start,
        end: lines.length,
        lastPage: lines[lines.length - 1].page,
      });
    }
  }
  if (embedded) addSubheadings(lines, byPosition);
  const sections = [...byPosition.values()].sort((a, b) => a.start - b.start);
  setEnds(sections, lines);
  const last = sections[sections.length - 1];
  if (last?.untilPage) {
    last.lastPage = last.untilPage;
    const end = lines.findIndex((line) => line.page > last.lastPage);
    if (end >= 0) last.end = end;
  }
  return sections;
}

export type PdfBook = ReturnType<typeof buildSections>;

function setEnds(sections: Section[], lines: Line[]): void {
  const stack: Section[] = [];
  for (const section of sections) {
    while (stack.length && stack[stack.length - 1].level >= section.level) {
      const previous = stack.pop();
      if (!previous) break;
      previous.end = section.start;
      previous.lastPage = lines[section.start - 1].page;
    }
    stack.push(section);
  }
}
