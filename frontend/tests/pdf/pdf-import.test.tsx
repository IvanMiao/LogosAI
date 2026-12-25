import '@testing-library/jest-dom/vitest';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { WorkspacePage } from '@/pages/workspace';
import { buildSections } from '@/features/pdf/pdf-sections';
import { readPdf, renderPdfPage, PdfError } from '@/features/pdf/pdf-reader';

vi.mock('@/features/pdf/pdf-reader', () => ({ readPdf: vi.fn(), renderPdfPage: vi.fn(), PdfError: class extends Error {} }));

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  render(<MemoryRouter><WorkspacePage userId="pdf-reader" hasApiKey model="gemini-2.5-flash" /></MemoryRouter>);
});

const file = new File(['placeholder'], 'Sample.PDF', { type: 'application/pdf' });

function mockBook(second: string, first = 'Private first page') {
  const pages = [first, second].map((text, index) => [
    { text, page: index + 1, x: 10, y: 80, size: 12, right: 90, edge: false, font: 'body' },
  ]);
  vi.mocked(readPdf).mockResolvedValueOnce(buildSections(pages, [{ page: 2, level: 0, title: 'Second' }], pages));
}

function mockLongBook(sectionCount: number) {
  const pages = Array.from({ length: sectionCount }, (_, index) => [
    { text: `Chapter ${index + 1} ${'word '.repeat(400)}`, page: index + 1, x: 10, y: 80, size: 12, right: 90, edge: false, font: 'body' },
  ]);
  const bookmarks = Array.from({ length: sectionCount }, (_, index) => ({
    page: index + 1,
    level: 0,
    title: index === 5 ? 'Transcendental Aesthetic' : `Chapter ${index + 1}`,
  }));
  vi.mocked(readPdf).mockResolvedValueOnce(buildSections(pages, bookmarks, pages));
}

it('auto-selects a short PDF for immediate preview and lets the reader narrow by chapter', async () => {
  const user = userEvent.setup();
  mockBook('Selected passage.');
  await user.upload(screen.getByLabelText('Open text file'), file);
  expect(await screen.findByText(/Private first page/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Import 2 pages' })).toBeEnabled();

  await user.click(screen.getByRole('button', { name: 'Chapters' }));
  await user.click(await screen.findByRole('checkbox', { name: /Second/ }));
  expect(screen.getByRole('region', { name: 'Text preview' })).toHaveTextContent('Selected passage.');
  expect(screen.queryByRole('region', { name: 'Reading surface' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Import 1 page' }));
  expect(await screen.findByRole('region', { name: 'Reading surface' })).toHaveTextContent('Selected passage.');
  expect(JSON.stringify(localStorage)).not.toContain('Private first page');
});

it('supports dropping a PDF file onto the import card', async () => {
  mockBook('Dropped PDF passage.');
  const form = screen.getByRole('region', { name: 'Start with a text' }).querySelector('form');
  expect(form).not.toBeNull();
  fireEvent.drop(form as Element, { dataTransfer: { files: [file] } });
  expect(await screen.findByText(/Dropped PDF passage\./)).toBeVisible();
});

it('surfaces the Close Reading limit upfront before and after importing an oversized range', async () => {
  const user = userEvent.setup();
  mockBook('a'.repeat(15_010));
  await user.upload(screen.getByLabelText('Open text file'), file);
  await user.click(await screen.findByRole('button', { name: 'Page range' }));
  await user.type(screen.getByLabelText(/PDF pages/), '2');
  expect(screen.getByText(/15,000 chars \/ 60 paragraphs/)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Import 1 page' }));
  expect(await screen.findByText(/15,000 characters/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Start Close Reading' })).toBeNull();
});

it('preserves the paste draft when returning from an OCR warning', async () => {
  const user = userEvent.setup();
  vi.mocked(readPdf).mockRejectedValueOnce(new PdfError('OCR unavailable'));
  await user.type(screen.getByLabelText('Source text'), 'Keep me');
  await user.upload(screen.getByLabelText('Open text file'), file);
  expect(await screen.findByRole('alert')).toHaveTextContent('OCR unavailable');
  await user.click(screen.getAllByRole('button', { name: 'Back to import' })[0]);
  expect(screen.getByLabelText('Source text')).toHaveValue('Keep me');
});

it('shows determinate loading progress and cancels extraction on Cancel', async () => {
  const user = userEvent.setup();
  vi.mocked(readPdf).mockImplementationOnce((_file, signal, progress) => {
    progress({ label: 'Reading PDF…', current: 4, total: 10 });
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('Cancelled'))));
  });
  await user.upload(screen.getByLabelText('Open text file'), file);
  expect(await screen.findByRole('progressbar', { name: 'Reading PDF…' })).toHaveAttribute('aria-valuenow', '4');
  expect(screen.getByText('4 / 10')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(vi.mocked(readPdf).mock.lastCall?.[1].aborted).toBe(true);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('trims an oversized selection via the suggested range before committing', async () => {
  const user = userEvent.setup();
  mockBook('a'.repeat(50_001));
  await user.upload(screen.getByLabelText('Open text file'), file);
  await user.click(await screen.findByRole('button', { name: 'Page range' }));
  await user.type(screen.getByLabelText(/PDF pages/), '1-2');
  expect(screen.getByRole('button', { name: 'Import reading' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: /Trim to pp\. 1/ }));
  expect(screen.getByLabelText(/PDF pages/)).toHaveValue('1');
  expect(screen.getByText('Private first page')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Import 1 page' })).toBeEnabled();
  expect(screen.queryByRole('region', { name: 'Reading surface' })).toBeNull();
});

it('clears chapter selections and reveals file details on demand', async () => {
  const user = userEvent.setup();
  mockLongBook(14);
  const book = new File(['placeholder'], 'Book name -- Author -- Publisher.pdf', { type: 'application/pdf' });
  await user.upload(screen.getByLabelText('Open text file'), book);
  expect(await screen.findByRole('heading', { name: 'Book name' })).toBeVisible();
  expect(screen.getByText(book.name)).not.toBeVisible();
  await user.click(screen.getByText('File details'));
  expect(screen.getByText(book.name)).toBeVisible();

  expect(screen.queryByRole('searchbox')).toBeNull();
  await user.click(screen.getByRole('checkbox', { name: /Transcendental Aesthetic/ }));
  expect(screen.getByText('1 of 14 sections selected')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(screen.getByRole('button', { name: 'Import reading' })).toBeDisabled();
});

function mockGaps() {
  const pages = ['Opening.', '', '', 'Ending.'].map((text, i) => text ? [
    { text, page: i + 1, x: 10, y: 80, size: 12, right: 90, edge: false, font: 'body' },
  ] : []);
  vi.mocked(readPdf).mockResolvedValueOnce(buildSections(pages, [], pages));
}

it('reviews skipped pages locally, keeps the range and imports only the readable text', async () => {
  const user = userEvent.setup();
  mockGaps();
  await user.upload(screen.getByLabelText('Open text file'), file);
  expect(await screen.findByText('Pages 2-3 will be skipped')).toBeVisible();
  expect(screen.getByText(/2 of 4 pages/)).toBeVisible();
  const gap = screen.getByRole('button', { name: 'Pages 2-3 skipped' });
  await user.click(gap);
  expect(await screen.findByLabelText('Original PDF page 2')).toBeVisible();
  expect(vi.mocked(renderPdfPage).mock.lastCall?.slice(0, 2)).toEqual([file, 2]);
  const signal = vi.mocked(renderPdfPage).mock.lastCall?.[3];
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByLabelText('Original PDF page 3')).toBeVisible();
  expect(signal?.aborted).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Back to preview' }));
  expect(screen.getByLabelText(/PDF pages/)).toHaveValue('1-4');
  await user.click(screen.getByRole('button', { name: 'Import 2 pages' }));
  const surface = await screen.findByRole('region', { name: 'Reading surface' });
  expect(surface).toHaveTextContent('Ending.');
  expect(surface).not.toHaveTextContent('skipped');
});

it('does not warn for excluded pages and allows inspection when none are readable', async () => {
  const user = userEvent.setup();
  mockGaps();
  await user.upload(screen.getByLabelText('Open text file'), file);
  const input = await screen.findByLabelText(/PDF pages/);
  fireEvent.change(input, { target: { value: '1,4' } });
  expect(screen.queryByText(/skipped/)).toBeNull();
  fireEvent.change(input, { target: { value: '2' } });
  expect(screen.getByRole('button', { name: 'Import reading' })).toBeDisabled();
  vi.mocked(renderPdfPage).mockRejectedValueOnce(new Error('Cannot render'));
  await user.click(screen.getByRole('button', { name: 'View PDF page 2' }));
  expect(await screen.findByText(/Could not display this page/)).toBeVisible();
  await user.keyboard('{Escape}');
  expect(input).toHaveValue('2');
});

it('links parent and child scopes, retains folded selections and navigates only included originals', async () => {
  const user = userEvent.setup();
  const names = ['Valley', 'Bridge', 'Delta', 'Sea'];
  const pages = names.map((text, i) => [
    { text, page: i + 1, x: 10, y: 80, size: 12, right: 90, edge: false, font: 'body' },
  ]);
  const outline = names.map((title, i) => ({ title, page: i + 1, level: i === 1 || i === 2 ? 1 : 0 }));
  vi.mocked(readPdf).mockResolvedValueOnce(buildSections(pages, outline, pages));
  await user.upload(screen.getByLabelText('Open text file'), file);
  await user.click(await screen.findByRole('button', { name: 'Chapters' }));
  const parent = screen.getByRole('checkbox', { name: /Valley/ });
  await user.click(parent);
  expect(screen.getByPlaceholderText('Sample · Valley')).toBeVisible();
  const child = screen.getByRole('checkbox', { name: /Bridge/ });
  expect(child).toBeChecked();
  await user.click(child);
  expect(parent).toBePartiallyChecked();
  expect(screen.getByPlaceholderText('Sample · pp. 1, 3')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Collapse Valley' }));
  expect(screen.queryByRole('checkbox', { name: /Bridge/ })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Original PDF' }));
  expect(await screen.findByLabelText('Original PDF page 1')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Next PDF page' }));
  expect(await screen.findByLabelText('Original PDF page 3')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Text' }));
  await user.click(screen.getByRole('button', { name: 'Expand Valley' }));
  expect(screen.getByRole('checkbox', { name: /Delta/ })).toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Import 2 pages' }));
  const surface = await screen.findByRole('region', { name: 'Reading surface' });
  expect(surface).toHaveTextContent('Valley');
  expect(surface).not.toHaveTextContent('Bridge');
});
