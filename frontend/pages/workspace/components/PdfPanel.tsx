import { selectChapters, selectedChapterTitle } from '@/features/pdf/pdf-chapters';
import { PdfChapterList } from './PdfChapterList';
import { PdfSkipNotice } from './PdfSkippedPages';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { ArrowLeft, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils/class-name';
import type { PdfReadProgress } from '@/features/pdf/pdf-reader';
import type { PdfBook } from '@/features/pdf/pdf-sections';
import {
  fitsWholeBookInCloseReading,
  selectPdf,
  type PdfImport,
} from '@/features/pdf/pdf-selection';
import {
  PdfErrorBody,
  PdfFileDetails,
  PdfLoadingBody,
  PdfPreviewPane,
} from './PdfPanelParts';

interface PanelProps {
  file: File;
  title: string;
  onTitleChange: (value: string) => void;
  onImport: (selection: PdfImport) => void;
  onChangeFile: (file: File) => void;
  onBack: () => void;
}

type Status = { progress: PdfReadProgress } | { error: string } | { book: PdfBook };
type ScopeMode = 'Chapters' | 'Page range';

function bookName(file: File): string {
  return file.name.replace(/\.pdf$/i, '').split(' -- ')[0].trim() || 'PDF';
}

function fullPageRange(pageCount: number): string {
  return pageCount <= 1 ? '1' : `1-${pageCount}`;
}

async function loadPdfBook(file: File, signal: AbortSignal, update: (status: Status) => void) {
  const { readPdf, PdfError } = await import('@/features/pdf/pdf-reader');
  signal.throwIfAborted();
  try {
    const book = await readPdf(file, signal, (progress) => update({ progress }));
    if (!signal.aborted) update({ book });
  } catch (error) {
    if (signal.aborted) return;
    if (error instanceof PdfError) update({ error: error.message });
    else throw error;
  }
}

function ScopeModeToggle({
  mode,
  onChange,
}: {
  mode: ScopeMode;
  onChange: (mode: ScopeMode) => void;
}): ReactElement {
  const modes: ScopeMode[] = ['Chapters', 'Page range'];
  return (
    <div className="border-b-2 border-border bg-surface-chrome p-3">
      <div role="group" aria-label="Reading range" className="grid grid-cols-2 border-2 border-border bg-input shadow-hard-sm">
        {modes.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={mode === item}
            onClick={() => onChange(item)}
            className={cn(
              'h-9 cursor-pointer border-e-2 border-border px-2 font-mono text-xs font-bold last:border-e-0 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              mode === item
                ? 'bg-secondary text-secondary-foreground'
                : 'bg-input text-foreground hover:bg-accent hover:text-accent-foreground',
            )}
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}

function PdfPageRangeInput({
  book,
  pages,
  wholeFitsMax,
  onChange,
}: {
  book: PdfBook;
  pages: string;
  wholeFitsMax: boolean;
  onChange: (value: string) => void;
}): ReactElement {
  const fullRange = fullPageRange(book.pageCount);
  return (
    <div className="p-4">
      <label htmlFor="pdf-page-range" className="block font-mono text-xs font-bold">
        PDF pages (1–{book.pageCount})
      </label>
      <Input
        id="pdf-page-range"
        className="mt-2"
        value={pages}
        maxLength={3200}
        placeholder="e.g. 3-7, 12"
        onChange={(event) => onChange(event.target.value)}
      />
      {wholeFitsMax && pages.trim() !== fullRange ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3 shadow-none"
          onClick={() => onChange(fullRange)}
        >
          Select all pages ({fullRange})
        </Button>
      ) : null}
    </div>
  );
}

function importLabel(count?: number): string {
  if (!count) return 'Import reading';
  return `Import ${count} ${count === 1 ? 'page' : 'pages'}`;
}

function defaultTitle(name: string, pages?: string, chapter?: string): string {
  if (chapter) return `${name} · ${chapter}`.slice(0, 80);
  return pages ? `${name} · pp. ${pages}` : name;
}

function PdfScope({ book, file, title, onTitleChange, onImport }: PanelProps & { book: PdfBook }): ReactElement {
  const autoWhole = useMemo(() => fitsWholeBookInCloseReading(book), [book]);
  const wholeFitsMax = useMemo(() => Boolean(selectPdf(book, fullPageRange(book.pageCount)).text), [book]);
  const [mode, setMode] = useState<ScopeMode>(() => {
    if (autoWhole || book.sections.length === 0) return 'Page range';
    return 'Chapters';
  });
  const [selected, setSelected] = useState(() => new Set<number>());
  const [pages, setPages] = useState(() => (autoWhole ? fullPageRange(book.pageCount) : ''));

  const result = useMemo(() => {
    if (mode === 'Chapters') return selected.size ? selectChapters(book, selected) : null;
    return pages.trim() ? selectPdf(book, pages) : null;
  }, [book, mode, pages, selected]);

  const name = bookName(file).slice(0, 60);
  const chapter = mode === 'Chapters' ? selectedChapterTitle(book.sections, selected) : undefined;
  const fallback = defaultTitle(name, result?.pages, chapter);

  return (
    <>
      <div className="grid border-b-2 border-border md:grid-cols-[42%_58%]">
        <div className="flex min-w-0 flex-col border-b-2 border-border bg-card md:border-e-2 md:border-b-0">
          {book.sections.length > 0 ? <ScopeModeToggle mode={mode} onChange={setMode} /> : null}
          {mode === 'Chapters' && book.sections.length > 0 ? (
            <PdfChapterList
              book={book}
              selected={selected}
              onChange={setSelected}
            />
          ) : (
            <PdfPageRangeInput
              book={book}
              pages={pages}
              wholeFitsMax={wholeFitsMax}
              onChange={setPages}
            />
          )}
          <PdfSkipNotice file={file} result={result} />
        </div>
        <PdfPreviewPane
          file={file}
          result={result}
          onSuggest={(range) => {
            setMode('Page range');
            setPages(range);
          }}
        />
      </div>
      <footer className="flex flex-wrap items-end justify-between gap-4 bg-surface-chrome p-4 text-surface-chrome-foreground sm:px-5">
        <div className="min-w-0 flex-auto sm:max-w-md">
          <label htmlFor="pdf-session-title" className="block font-mono text-xs font-bold">
            Session title <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input
            id="pdf-session-title"
            className="mt-1.5"
            value={title}
            maxLength={160}
            placeholder={fallback}
            onChange={(event) => onTitleChange(event.target.value)}
          />
        </div>
        <Button
          type="button"
          className="h-11 max-sm:w-full"
          disabled={!result?.text}
          onClick={() => {
            if (result?.text) onImport({ title: fallback, pages: result.pages, text: result.text });
          }}
        >
          {importLabel(result?.text ? result.pageCount : undefined)}
        </Button>
      </footer>
    </>
  );
}

export function PdfPanel(props: PanelProps): ReactElement {
  const { file, onBack, onChangeFile } = props;
  const [status, setStatus] = useState<Status>({ progress: { label: 'Opening PDF…' } });
  const changeFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadPdfBook(file, controller.signal, setStatus).catch(() => {
      if (!controller.signal.aborted) {
        setStatus({ error: 'Could not read this PDF. Choose another file or paste the text.' });
      }
    });
    return () => controller.abort();
  }, [file]);

  const handleChangePdf = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0];
    event.target.value = '';
    if (!next) return;
    setStatus({ progress: { label: 'Opening PDF…' } });
    onChangeFile(next);
  };

  return (
    <section aria-labelledby="pdf-heading" className="mx-auto my-6 w-full max-w-5xl px-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-2 font-sans text-sm font-semibold hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to import
        </button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => changeFileRef.current?.click()}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Change PDF
        </Button>
      </div>
      <div className="border-2 border-border bg-card text-card-foreground shadow-hard">
        <header className="border-b-2 border-border bg-surface-chrome px-4 py-3.5 text-surface-chrome-foreground sm:px-5">
          <h1 id="pdf-heading" className="truncate font-mono text-lg font-black sm:text-xl" title={file.name}>
            {bookName(file)}
          </h1>
          {'book' in status ? <PdfFileDetails book={status.book} file={file} /> : null}
        </header>
        {'progress' in status ? <PdfLoadingBody progress={status.progress} onCancel={onBack} /> : null}
        {'error' in status ? (
          <PdfErrorBody
            error={status.error}
            onChooseAnother={() => changeFileRef.current?.click()}
            onBack={onBack}
          />
        ) : null}
        {'book' in status ? <PdfScope key={file.name + file.size} {...props} book={status.book} /> : null}
      </div>
      <input
        ref={changeFileRef}
        type="file"
        aria-label="Change PDF file"
        accept=".pdf,application/pdf"
        hidden
        onChange={handleChangePdf}
      />
    </section>
  );
}
