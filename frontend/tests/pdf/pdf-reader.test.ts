// @vitest-environment node
import { expect, it } from 'vitest';
import { GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readPdf } from '@/features/pdf/pdf-reader';
import { selectPdf } from '@/features/pdf/pdf-selection';

// Node loads the same PDF.js worker as a module instead of using Vite's asset URL.
GlobalWorkerOptions.workerSrc = 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';

function pdfFile(...pages: string[]) {
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${kids.length} /Kids [${kids.join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (const content of pages) {
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> '
        + `/Contents ${objects.length + 2} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  }
  return assemble(objects);
}

function assemble(objects: string[]) {
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  const start = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return new File([pdf], 'example.pdf');
}

function parse(file: File) {
  return readPdf(file, new AbortController().signal, () => undefined);
}

it('extracts actual PDF text runs and restores a paragraph', async () => {
  const book = await parse(pdfFile('BT /F1 12 Tf 50 600 Td (A short) Tj 0 -15 Td (sentence.) Tj ET'));
  expect(selectPdf(book, '1').text).toBe('A short sentence.');
});

it('reports missing text separately from an unreadable file', async () => {
  await expect(parse(pdfFile('10 20 100 200 re f'))).rejects.toThrow(/OCR/);
  await expect(parse(new File(['broken'], 'bad.pdf'))).rejects.toThrow(/PDF/i);
});

it('rejects large files before reading their bytes', async () => {
  const file = pdfFile('');
  Object.defineProperty(file, 'size', { value: 20_000_001 });
  await expect(parse(file)).rejects.toThrow(/20 MB/);
});

function at(text: string, x: number, y: number, size = 12): string {
  return `BT /F1 ${size} Tf ${x} ${y} Td (${text}) Tj ET\n`;
}

it('reads uneven columns on either side of a spanning heading in visual order', async () => {
  const band = (y: number) => at('Right one', 270, y - 2) + at('Left one', 45, y)
    + at('Left two.', 45, y - 15) + at('Right two.', 270, y - 17);
  const title = 'A heading that crosses the gutter';
  const book = await parse(pdfFile(band(500) + at(title, 155, 550, 18) + band(600)));
  const text = 'Left one Left two.\n\nRight one Right two.';
  expect(selectPdf(book, '1').text).toBe([text, title, text].join('\n\n'));
});

it('keeps three columns separate even when every baseline is shared', async () => {
  const rows = [600, 585].map((y, i) => ['First', 'Second', 'Third']
    .map((word, n) => at(`${word} line ${i + 1}`, 40 + n * 180, y)).join(''));
  const book = await parse(pdfFile(rows.join('')));
  expect(selectPdf(book, '1').text).toBe(
    'First line 1 First line 2\n\nSecond line 1 Second line 2\n\nThird line 1 Third line 2',
  );
});

it('keeps tabular values and contents page numbers with their row', async () => {
  const rows = ['Alpha', 'Beta', 'Gamma'].map((name, i) =>
    at(name, 60, 600 - i * 16) + at(String(i + 10), 340, 600 - i * 16));
  const book = await parse(pdfFile(rows.join('')));
  expect(book.lines.map((line) => line.text)).toEqual(['Alpha 10', 'Beta 11', 'Gamma 12']);
});

it('keeps repeated prose but filters stable odd/even running heads and folios', async () => {
  const pages = Array.from({ length: 6 }, (_, index) =>
    at(index % 2 ? 'The water' : 'The sky', index % 2 ? 40 : 440, 766, 9)
    + at('Never forget.', 50, 720) + at('Another sentence.', 50, 705)
    + at(String(index + 1), 300, 30, 10));
  const book = await parse(pdfFile(...pages));
  expect(book.lines.map((l) => l.text)).toEqual(Array(6).fill(['Never forget.', 'Another sentence.']).flat());
});

it('does not drop repeated sentences even when isolated near the top', async () => {
  const page = at('Never forget.', 50, 720) + at('A verse.', 50, 600);
  const book = await parse(pdfFile(page, page, page));
  expect(book.lines.filter((l) => l.text === 'Never forget.')).toHaveLength(3);
});

it('skips a page with only edge text over a scan and keeps a genuine short page', async () => {
  const image = 'q 480 0 0 570 60 100 cm BI /W 1 /H 1 /BPC 8 /CS /G /F /AHx ID 44> EI Q\n';
  const scan = image + at('Confidential', 50, 752, 10);
  const book = await parse(pdfFile(at('Before', 50, 600), scan, at('After.', 50, 600), at('Epilogue', 50, 720, 20)));
  expect(selectPdf(book, '1-4')).toMatchObject({ skipped: '2', pages: '1, 3-4', text: 'Before\n\nAfter.\n\nEpilogue' });
  await expect(parse(pdfFile(scan))).rejects.toThrow(/OCR/);
});

// The heading is below the body and painted last. Only the structure tree
// gives the intended order. Both paragraphs share a typeface and line spacing.
function taggedFile(extra = '', headingIds = '2') {
  const marked = (id: number, text: string, y: number) =>
    `/Span << /MCID ${id} >> BDC\n${at(text, 50, y)}EMC\n`;
  const content = marked(0, 'First', 600) + marked(1, 'Second', 585) + marked(2, 'The crossing', 570) + extra;
  return assemble([
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 6 0 R /MarkInfo << /Marked true >> >>',
    '<< /Type /Pages /Count 1 /Kids [4 0 R] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> '
      + '/Contents 5 0 R /StructParents 0 >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /StructTreeRoot /K [7 0 R 8 0 R 9 0 R] /ParentTree 10 0 R >>',
    `<< /Type /StructElem /S /H2 /P 6 0 R /Pg 4 0 R /K [${headingIds}] >>`,
    '<< /Type /StructElem /S /P /P 6 0 R /Pg 4 0 R /K 0 >>',
    '<< /Type /StructElem /S /P /P 6 0 R /Pg 4 0 R /K 1 >>',
    '<< /Nums [0 [8 0 R 9 0 R 7 0 R]] >>',
  ]);
}

it('uses tagged heading levels, paragraph boundaries and logical order ahead of coordinates', async () => {
  const book = await parse(taggedFile());
  expect(selectPdf(book, '1').text).toBe('The crossing\n\nFirst\n\nSecond');
  expect(book.sections).toMatchObject([{ title: 'The crossing', level: 1, start: 0 }]);
});

it('falls back to geometry without losing content when the tags are incomplete or duplicated', async () => {
  const partial = await parse(taggedFile(at('Missing label', 50, 555)));
  expect(selectPdf(partial, '1').text).toBe('First Second The crossing Missing label');
  const duplicate = await parse(taggedFile('', '2 2'));
  expect(selectPdf(duplicate, '1').text).toBe('First Second The crossing');
});

it('keeps a superscript note with its sentence', async () => {
  const content = at('A note', 50, 600) + at('1', 85, 605, 7) + at('continues.', 93, 600);
  expect(selectPdf(await parse(pdfFile(content)), '1').text).toBe('A note1 continues.');
});

it('preserves aligned field/value rows instead of reading all field names first', async () => {
  const fields = ['Starting date:', 'Review date:', 'Closing date:'];
  const rows = fields.map((name, i) => at(name, 60, 600 - i * 16) + at('Next week', 320, 600 - i * 16));
  const book = await parse(pdfFile(rows.join('')));
  expect(book.lines.map((l) => l.text)).toEqual(fields.map((field) => field + ' Next week'));
});

it('separates margin furniture from a two-column body without making false chapters', async () => {
  const pages = Array.from({ length: 5 }, (_, i) =>
    at(String(i + 1), 40, 750, 9) + at('River life', 350, 750, 9)
    + at('First verse', 40, 650) + at('Second verse', 320, 650)
    + at('flows on.', 40, 635) + at('ends here.', 320, 635));
  const book = await parse(pdfFile(...pages));
  expect(book.sections).toEqual([]);
  expect(selectPdf(book, '2').text).toBe('First verse flows on.\n\nSecond verse ends here.');
});

it('falls back if the content stream uses a marked-content ID twice', async () => {
  const extra = `/Span << /MCID 0 >> BDC\n${at('Also retained', 50, 555)}EMC\n`;
  expect(selectPdf(await parse(taggedFile(extra)), '1').text).toBe('First Second The crossing Also retained');
});

it('allows a column to start in the margin zone when its lines are continuous', async () => {
  const page = [718, 703].map((y, i) =>
    at('Left side ' + i, 50, y) + at('Right side ' + i, 315, y)).join('');
  const book = await parse(pdfFile(page));
  expect(book.lines.map((l) => l.text)).toEqual(['Left side 0', 'Left side 1', 'Right side 0', 'Right side 1']);
});
