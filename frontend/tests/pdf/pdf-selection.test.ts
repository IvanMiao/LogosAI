import { chapterRows, selectChapters, selectedChapterTitle, toggleChapter } from '@/features/pdf/pdf-chapters';
import { describe, expect, it } from 'vitest';
import { cleanMargins } from '@/features/pdf/pdf-margins';
import { joinWrapped, type Line } from '@/features/pdf/pdf-layout';
import { buildSections } from '@/features/pdf/pdf-sections';
import {
  exceedsCloseLimit,
  fitsWholeBookInCloseReading,
  parsePages,
  selectPdf,
} from '@/features/pdf/pdf-selection';

function line(page: number, text: string, y = 500, size = 12): Line {
  return { page, text, x: 50, right: 300, y, size, font: 'body', edge: y > 700 || y < 50 };
}

describe('PDF scope', () => {
  it('joins wrapped text across pages after dropping headers and page numbers', () => {
    const raw = ['La littéra-', 'ture est', 'ici.'].map((text, i) => [
      line(i + 1, 'The same book', 740), line(i + 1, text), line(i + 1, String(i + 1), 30),
    ]);
    const book = buildSections(cleanMargins(raw), [], raw);
    expect(selectPdf(book, '3, 1-2, 1')).toMatchObject({ text: 'La littérature est ici.', pages: '1-3' });
    expect(selectPdf(book, '3, 1').text).toBe('La littéra-\n\nici.');
    expect(joinWrapped('这是', '正文')).toBe('这是正文');
  });

  it('respects page-internal boundaries and deduplicates overlapping parent and child scopes', () => {
    const pages = [[line(1, 'Chapter I', 600), line(1, '1. Small section', 540, 16),
      line(1, 'First'), line(1, 'Chapter II', 460), line(1, 'Next', 430)]];
    const book = buildSections(pages, [
      { title: 'Chapter I', page: 1, level: 0 }, { title: 'Chapter II', page: 1, level: 0 },
    ], pages);
    expect(book.sections[1]).toMatchObject({ title: '1. Small section', inferred: true });
    expect(selectPdf(book, new Set([0, 1])).text).toBe('Chapter I\n\n1. Small section\n\nFirst');
    expect(selectPdf(book, new Set([1])).text).toBe('1. Small section\n\nFirst');
  });

  it('calibrates a printed table of contents against folios and handles spaced digits', () => {
    const raw = Array.from({ length: 14 }, (_, i) => [line(i + 1, 'Body'), line(i + 1, String(i), 20)]);
    raw[0] = ['Table des matières', 'Chapitre 1. Introduction 2', 'Le texte 1 0', 'Chapitre 2. Suite 12']
      .map((text) => line(1, text));
    const book = buildSections(cleanMargins(raw), [], raw);
    expect(book.sections.map((section) => section.page)).toEqual([3, 11, 13]);
  });

  it('falls back to headings, skips image pages and rejects invalid ranges', () => {
    const pages = [[line(1, '第一章 开始'), line(1, '正文', 480)], [], [line(3, 'Chapter III'), line(3, 'Body', 470)]];
    const book = buildSections(pages, [], pages);
    expect(book.sections).toHaveLength(2);
    expect(selectPdf(book, '1-3')).toMatchObject({ skipped: '2', pages: '1, 3' });
    expect(selectPdf(book, '2').error).toMatch(/OCR/);
    for (const range of ['2-1', '0', '4', '1,', '1.5', '1e2']) expect(parsePages(range, 3)).toBeNull();
  });

  it('suggests a smaller range without including a partial chapter page', () => {
    const pages = [[line(1, 'Unselected'), line(1, 'Chapter I', 470)],
      ...Array.from({ length: 6 }, (_, index) => [line(index + 2, 'x'.repeat(9000))])];
    const book = buildSections(pages, [{ page: 1, title: 'Chapter I', level: 0 }], pages);
    const selection = selectPdf(book, new Set([1]));
    expect(selection.error).toMatch(/50,000/);
    expect(selection.suggestion).toBe('2');
    expect(selectPdf(book, '2-3').suggestion).toBe('2');
  });

  it('bounds reading and close reading separately without truncation', () => {
    const pages = [[line(1, 'a'.repeat(50_001))]];
    const largeBook = buildSections(pages, [], pages);
    expect(selectPdf(largeBook, '1').error).toMatch(/50,000/);
    expect(fitsWholeBookInCloseReading(largeBook)).toBe(false);
    expect(fitsWholeBookInCloseReading(buildSections([[line(1, 'Short paper.')]], [], [[line(1, 'Short paper.')]]))).toBe(true);
    expect(exceedsCloseLimit('a'.repeat(15_000), 60)).toBe(false);
    expect(exceedsCloseLimit('a'.repeat(15_001), 1)).toBe(true);
    expect(exceedsCloseLimit('hello', 61)).toBe(true);
  });
});

describe('chapter openings confirmed by running heads', () => {
  function scannedPages() {
    const pages = Array.from({ length: 22 }, (_, i) => [line(i + 1, 'A familiar passage from this book.')]);
    pages[0] = [line(1, 'Book cover', 660, 26)];
    pages[1] = [line(2, 'The garden', 650), line(2, 'First passage.', 550)];
    pages[2] = [line(3, 'The garden 1', 750), line(3, 'A familiar passage.', 690)];
    pages[3] = [line(4, 'AB The garden', 750), line(4, 'A familiar passage.', 690)];
    pages[5] = [line(6, 'zqx qyr xxz fz '.repeat(12), 550, 32)];
    pages[6] = [line(7, '2', 720), line(7, 'A study', 670), line(7, 'of colour', 652), line(7, 'Second passage.', 580)];
    pages[7] = [line(8, 'A study of colour 6', 750), line(8, 'A familiar passage.', 690)];
    pages[15] = [line(16, 'INDEX*', 660), line(16, 'First entry.', 600)];
    pages[17] = [line(18, 'Index 16', 730), line(18, 'Last entry.', 680)];
    pages[18] = [line(19, 'Publisher catalogue')];
    return pages;
  }

  it('joins wrapped headings, ignores false titles and ends before unrelated back matter', () => {
    const raw = scannedPages();
    const book = buildSections(cleanMargins(raw), [], raw);
    expect(book.sections.map((s) => [s.title, s.page, s.lastPage])).toEqual([
      ['The garden', 2, 5], ['A study of colour', 7, 15], ['Index', 16, 18],
    ]);
    const result = selectPdf(book, new Set([book.sections[1].start]));
    expect(result.text).toMatch(/^A study of colour\n\nSecond passage/);
    expect(result.text).not.toContain('colour 6');
    expect(selectPdf(book, new Set([book.sections[2].start])).text).not.toContain('Publisher');
    expect(selectPdf(book, '4').text).toBe('A familiar passage.');
    expect(book.rejected).toEqual([6]);
    expect(selectPdf(book, '5-7')).toMatchObject({ skipped: '6', pages: '5, 7' });
  });

  it('keeps pages with repeated prose despite variable font sizes', () => {
    const raw = scannedPages();
    raw[5] = Array.from({ length: 8 }, (_, i) => line(6, 'A familiar passage from this book.', 600 - 15 * i, 8 + i));
    const book = buildSections(cleanMargins(raw), [], raw);
    expect(selectPdf(book, '6').text).toContain('familiar passage');
  });
});

it('places gaps before, within and after the requested text without splitting continuous prose', () => {
  const pages = [[], [line(2, 'A long')], [line(3, 'sentence.')], [], [], [line(6, 'End.')], []];
  const book = buildSections(pages, [], pages);
  expect(selectPdf(book, '6-7, 1-4')).toMatchObject({
    missing: [1, 4, 7], pageCount: 3, text: 'A long sentence.\n\nEnd.',
    parts: [
      { pages: [1] }, { pages: [2, 3], text: 'A long sentence.' },
      { pages: [4] }, { pages: [6], text: 'End.' }, { pages: [7] },
    ],
  });
});

it('excludes a nested section on a shared page without losing parent text or including its sibling twice', () => {
  const names = ['Parent', 'Child', 'Nested', 'Sibling'];
  const pages = [names.map((name, i) => line(1, name, 660 - i * 32))];
  const book = buildSections(pages, names.map((title, i) => ({ title, page: 1, level: [0, 1, 2, 1][i] })), pages);
  const { sections } = book;
  const full = toggleChapter(sections, new Set(), sections[0]);
  expect(selectedChapterTitle(sections, full)).toBe('Parent');
  const partial = toggleChapter(sections, full, sections[1]);
  expect(chapterRows(sections, partial).map((row) => row.count)).toEqual([2, 0, 0, 1]);
  expect(selectChapters(book, partial)).toMatchObject({ text: 'Parent\n\nSibling', missing: [], pageCount: 1 });
  expect(selectedChapterTitle(sections, partial)).toBeUndefined();
  expect(toggleChapter(sections, partial, sections[0])).toEqual(full);
});

it('keeps genuine missing pages in a fully selected parent scope', () => {
  const pages = [[line(1, 'Parent')], [line(2, 'First')], [], [line(4, 'Last')]];
  const book = buildSections(pages, [
    { title: 'Parent', page: 1, level: 0 }, { title: 'First', page: 2, level: 1 }, { title: 'Last', page: 4, level: 1 },
  ], pages);
  expect(selectChapters(book, new Set([0, 1, 2]))).toMatchObject({ missing: [3] });
});
