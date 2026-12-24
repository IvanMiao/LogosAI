// @vitest-environment node
import { expect, it } from 'vitest';
import { GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readPdf } from '@/features/pdf/pdf-reader';
import { selectPdf } from '@/features/pdf/pdf-selection';

// Node loads the same PDF.js worker as a module instead of using Vite's asset URL.
GlobalWorkerOptions.workerSrc = 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';

function pdfFile(content: string) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  const start = pdf.length;
  pdf += 'xref\n0 6\n0000000000 65535 f \n' + offsets.join('');
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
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
