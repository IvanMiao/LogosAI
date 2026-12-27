import { OriginalPage, PdfPreviewParts } from './PdfSkippedPages';
import { useMemo, useState, type ReactElement } from 'react';
import { ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/class-name';
import type { PdfReadProgress } from '@/features/pdf/pdf-reader';
import type { PdfBook } from '@/features/pdf/pdf-sections';
import {
  exceedsCloseLimit,
  pageLabel,
  type PdfPreviewResult,
} from '@/features/pdf/pdf-selection';

export function PdfLoadingBody({ progress, onCancel }: { progress: PdfReadProgress; onCancel: () => void }): ReactElement {
  const percent = progress.current && progress.total
    ? Math.min(100, Math.round((progress.current / progress.total) * 100))
    : undefined;
  return (
    <div className="p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3 font-mono text-sm">
        <p role="status" className="font-bold">{progress.label}</p>
        {progress.current && progress.total ? (
          <span className="text-xs tabular-nums text-muted-foreground">
            {progress.current} / {progress.total}
          </span>
        ) : null}
      </div>
      <div
        role="progressbar"
        aria-label={progress.label}
        aria-valuemin={0}
        aria-valuemax={progress.total ?? 100}
        aria-valuenow={progress.current ?? 0}
        className="mt-3 h-2.5 w-full border-2 border-border bg-input"
      >
        <div
          className="h-full bg-secondary transition-[width] duration-150"
          style={{ width: `${percent ?? 12}%` }}
        />
      </div>
      <div aria-hidden="true" className="mt-5 space-y-2.5">
        <div className="h-3 w-2/5 bg-muted" />
        <div className="h-3 w-11/12 bg-muted" />
        <div className="h-3 w-4/5 bg-muted" />
      </div>
      <div className="mt-6 flex justify-end">
        <Button type="button" variant="outline" size="sm" className="shadow-none" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function PdfErrorBody({
  error,
  onChooseAnother,
  onBack,
}: {
  error: string;
  onChooseAnother: () => void;
  onBack: () => void;
}): ReactElement {
  return (
    <div className="p-5 sm:p-6">
      <div role="alert" className="border-2 border-border bg-danger-subtle p-4 font-sans text-sm text-foreground">
        <p className="font-bold text-error-foreground">{error}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" variant="outline" size="sm" className="shadow-none" onClick={onChooseAnother}>
          Choose another file
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          Back to import
        </Button>
      </div>
    </div>
  );
}

export function PdfFileDetails({ book, file }: { book: PdfBook; file: File }): ReactElement {
  const missing = useMemo(() => {
    const empty = new Set(Array.from({ length: book.pageCount }, (_, index) => index + 1));
    for (const line of book.lines) empty.delete(line.page);
    return empty;
  }, [book]);

  return (
    <details className="mt-1 font-sans text-xs text-muted-foreground sm:text-sm">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
        <span>{book.pageCount} pages</span>
        <span className="inline-flex items-center gap-1 text-foreground underline underline-offset-2">
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
          File details
        </span>
      </summary>
      <div className="mt-3 space-y-1 break-words border-t border-border/30 pt-2.5">
        <p className="font-mono text-xs text-foreground">{file.name}</p>
        <p>The PDF stays on this device. Only the imported text, title and page range sync.</p>
        {missing.size > 0 ? (
          <p>Pages without reliable text (OCR unavailable): {pageLabel(missing)}</p>
        ) : null}
        {book.rejected.length > 0 ? (
          <p>Some scanned pages contain recognition errors. Check the preview before importing.</p>
        ) : null}
      </div>
    </details>
  );
}

interface PdfPreviewNoticeProps {
  result: PdfPreviewResult;
  onSuggest: (pages: string) => void;
}

function PdfPreviewNotice({ result, onSuggest }: PdfPreviewNoticeProps): ReactElement | null {
  if (result.error !== undefined) {
    return (
      <div role="alert" className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-3 border-2 border-border bg-danger-subtle p-3 font-sans text-sm text-foreground">
        <p className="min-w-0 flex-1 font-semibold text-error-foreground">{result.error}</p>
        {result.suggestion ? (
          <Button type="button" size="sm" variant="outline" className="bg-card shadow-none" onClick={() => onSuggest(result.suggestion ?? '')}>
            Trim to pp. {result.suggestion}
          </Button>
        ) : null}
      </div>
    );
  }
  if (!exceedsCloseLimit(result.text, result.count)) return null;
  return (
    <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-3 border-2 border-border bg-warning-subtle p-3 font-sans text-sm text-foreground">
      <p className="min-w-0 flex-1">
        Exceeds Close Reading limit (15,000 chars / 60 paragraphs). Passage questions still work.
      </p>
      {result.suggestion ? (
        <Button type="button" size="sm" variant="outline" className="bg-card shadow-none" onClick={() => onSuggest(result.suggestion)}>
          Trim to pp. {result.suggestion}
        </Button>
      ) : null}
    </div>
  );
}

function PreviewToggle({ original, onChange }: { original: boolean; onChange: (value: boolean) => void }): ReactElement {
  return (
    <div role="group" aria-label="Preview mode" className="flex border-2 border-border bg-input text-xs font-bold">
      {['Text', 'Original PDF'].map((label) => (
        <button key={label} type="button" aria-pressed={original === (label === 'Original PDF')}
          onClick={() => onChange((label === 'Original PDF'))}
          className={cn('h-9 cursor-pointer border-e-2 border-border px-3 last:border-e-0',
            original === (label === 'Original PDF') ? 'bg-secondary text-secondary-foreground' : 'hover:bg-accent hover:text-accent-foreground')}>
          {label}
        </button>
      ))}
    </div>
  );
}

function PageNavigation({ pages, index, change }: {
  pages: number[];
  index: number;
  change: (page: number) => void;
}): ReactElement {
  return (
    <div className="flex items-center gap-1 text-xs tabular-nums">
      <Button type="button" variant="ghost" size="sm" aria-label="Previous PDF page" disabled={index === 0}
        onClick={() => change(pages[index - 1])}><ChevronLeft size={17} /></Button>
      <span role="status">PDF p. {pages[index]}</span>
      <Button type="button" variant="ghost" size="sm" aria-label="Next PDF page" disabled={index === pages.length - 1}
        onClick={() => change(pages[index + 1])}><ChevronRight size={17} /></Button>
    </div>
  );
}

function PreviewHeader({ result, original, onChange, children }: {
  result: PdfPreviewResult | null;
  original: boolean;
  onChange: (value: boolean) => void;
  children: ReactElement;
}): ReactElement {
  return (
    <header className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-border bg-surface-chrome px-4 py-3 font-mono text-surface-chrome-foreground">
      {result?.text ? <PreviewToggle original={original} onChange={onChange} /> :
        <h2 className="text-xs font-black uppercase tracking-[0.08em]">Preview</h2>}
      {original && children}
      {!original && result?.text && (
        <p role="status" className="text-xs tabular-nums text-muted-foreground">
          {result.skipped ? `${result.pageCount} of ${result.pageCount + result.missing.length} pages` : `pp. ${result.pages}`} · {result.text.length.toLocaleString()} chars · {result.count} paragraphs
        </p>
      )}
    </header>
  );
}

export function PdfPreviewPane({
  file,
  result,
  onSuggest,
}: {
  file: File;
  result: PdfPreviewResult | null;
  onSuggest: (pages: string) => void;
}): ReactElement {
  const [original, setOriginal] = useState(false);
  const [page, setPage] = useState(1);
  const pages = result?.text ? result.pageNumbers : [];
  const index = Math.max(0, pages.indexOf(page));
  const showOriginal = original && pages.length > 0;
  return (
    <section
      aria-label="Text preview"
      className="flex min-w-0 flex-col bg-paper text-paper-foreground md:h-[clamp(24rem,48vh+5rem,34rem)] max-md:max-h-[max(60vh,22rem)]"
    >
      <PreviewHeader result={result} original={showOriginal} onChange={setOriginal}>
        <PageNavigation pages={pages} index={index} change={setPage} />
      </PreviewHeader>
      {showOriginal && <OriginalPage file={file} page={pages[index]} key={pages[index]} />}
      {result ? (
        <>
          <PdfPreviewNotice result={result} onSuggest={onSuggest} />
          {result.text ? (
            <div hidden={showOriginal}
              key={result.pages}
              className="custom-scrollbar min-h-32 flex-1 overflow-y-auto px-5 py-4 font-serif text-base leading-relaxed whitespace-pre-wrap break-words"
              tabIndex={0}
            >
              <div className="max-w-[68ch]">
                {result.parts.length ? <PdfPreviewParts file={file} parts={result.parts} /> : result.text}
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-center font-sans text-sm text-muted-foreground">
          <p>Select chapters or enter pages to preview.</p>
        </div>
      )}
    </section>
  );
}
