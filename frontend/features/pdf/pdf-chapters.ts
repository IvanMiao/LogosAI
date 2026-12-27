import type { PdfBook, Section } from './pdf-sections';
import { selectPdf } from './pdf-selection';

// Each checkbox owns the lines before the next heading. The tree controls
// which of these disjoint ranges to include, even for headings on one page.
export function selectChapters(book: PdfBook, selected: Set<number>) {
  const sections = chapterRows(book.sections, selected).map(({ section, size, count }, index) => {
    if (count === size) return section;
    const next = book.sections[index + 1];
    if (!next || next.start >= section.end) return section;
    const lastPage = Math.max(book.lines[next.start - 1].page, next.page - 1);
    return { ...section, end: next.start, lastPage };
  });
  return selectPdf({ ...book, sections }, selected);
}

export function selectedChapterTitle(sections: Section[], selected: Set<number>): string | undefined {
  const first = sections.find((section) => selected.has(section.start));
  if (!first) return undefined;
  const complete = sections.every(({ start }) =>
    selected.has(start) === (start >= first.start && start < first.end));
  return complete ? first.title : undefined;
}

export function toggleChapter(sections: Section[], selected: Set<number>, section: Section): Set<number> {
  const group = sections.filter(({ start }) => start >= section.start && start < section.end);
  const clear = group.every(({ start }) => selected.has(start));
  const next = new Set(selected);
  for (const { start } of group) {
    if (clear) next.delete(start);
    else next.add(start);
  }
  return next;
}

// Count selected descendants in one pass, including collapsed sections.
export function chapterRows(sections: Section[], selected: Set<number>) {
  const rows = sections.map((section) => ({ section, size: 1, count: Number(selected.has(section.start)) }));
  const stack: typeof rows = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    while (stack.length && stack[stack.length - 1].section.start < row.section.end) {
      const child = stack.pop();
      if (!child) break;
      row.size += child.size;
      row.count += child.count;
    }
    stack.push(row);
  }
  return rows;
}
