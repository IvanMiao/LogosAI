import { useMemo, type ReactElement } from 'react';
import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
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
        {missing.size > 0 ? <span>· {missing.size} skipped</span> : null}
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

interface PdfChapterListProps {
  book: PdfBook;
  query: string;
  onQueryChange: (value: string) => void;
  selected: Set<number>;
  onChange: (selection: Set<number>) => void;
}

export function PdfChapterList({
  book,
  query,
  onQueryChange,
  selected,
  onChange,
}: PdfChapterListProps): ReactElement {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleSections = useMemo(() => (
    normalizedQuery
      ? book.sections.filter((section) => section.title.toLocaleLowerCase().includes(normalizedQuery))
      : book.sections
  ), [book.sections, normalizedQuery]);

  const toggle = (start: number) => {
    const next = new Set(selected);
    if (next.has(start)) next.delete(start);
    else next.add(start);
    onChange(next);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {book.sections.length >= 12 ? (
        <div className="border-b-2 border-border bg-surface-chrome px-3 py-2">
          <SearchField
            label="Filter chapters"
            value={query}
            placeholder="Filter chapters…"
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </div>
      ) : null}
      <div className="flex items-center justify-between border-b border-border/25 px-3 py-1.5 font-mono text-[11px] font-bold text-muted-foreground tabular-nums">
        <span>
          {selected.size > 0
            ? `${selected.size} selected`
            : `${visibleSections.length} ${book.inferred ? 'detected sections' : 'sections'}`}
        </span>
        {selected.size > 0 ? (
          <button
            type="button"
            className="cursor-pointer text-foreground underline underline-offset-2"
            onClick={() => onChange(new Set())}
          >
            Clear
          </button>
        ) : null}
      </div>
      <fieldset className="custom-scrollbar min-w-0 max-h-[34vh] overflow-y-auto md:max-h-[min(46vh,26rem)]">
        <legend className="sr-only">Select chapters</legend>
        {visibleSections.length > 0 ? visibleSections.map((section) => {
          const isChecked = selected.has(section.start);
          return (
            <label
              key={section.start}
              className={cn(
                'flex cursor-pointer items-baseline gap-2.5 border-b border-border/15 py-2.5 pe-3 font-sans text-sm last:border-0',
                isChecked ? 'bg-info-subtle font-semibold text-foreground' : 'hover:bg-muted/50',
              )}
              style={{ paddingInlineStart: 12 + Math.min(section.level, 4) * 14 }}
            >
              <input
                type="checkbox"
                className="size-4 shrink-0 self-center accent-foreground"
                checked={isChecked}
                onChange={() => toggle(section.start)}
              />
              <span className="min-w-0 flex-1 break-words">
                {section.title}
                {section.inferred && !book.inferred ? (
                  <small className="ms-1.5 text-muted-foreground">Detected</small>
                ) : null}
              </span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                {section.page === section.lastPage ? section.page : `${section.page}–${section.lastPage}`}
              </span>
            </label>
          );
        }) : (
          <p className="p-4 font-sans text-sm text-muted-foreground">No chapters match.</p>
        )}
      </fieldset>
    </div>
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

export function PdfPreviewPane({
  result,
  onSuggest,
}: {
  result: PdfPreviewResult | null;
  onSuggest: (pages: string) => void;
}): ReactElement {
  return (
    <section
      aria-label="Text preview"
      className="flex min-w-0 flex-col bg-paper text-paper-foreground md:h-[clamp(24rem,48vh+5rem,34rem)] max-md:max-h-[max(60vh,22rem)]"
    >
      <header className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-border bg-surface-chrome px-4 py-1.5 font-mono text-surface-chrome-foreground">
        <h2 className="text-xs font-black uppercase tracking-[0.08em]">Preview</h2>
        {result && result.error === undefined ? (
          <p role="status" className="text-xs tabular-nums text-muted-foreground">
            pp. {result.pages} · {result.text.length.toLocaleString()} chars · {result.count} paragraphs
          </p>
        ) : null}
      </header>
      {result ? (
        <>
          <PdfPreviewNotice result={result} onSuggest={onSuggest} />
          {result.error === undefined && result.skipped ? (
            <p className="mx-4 mt-2 font-sans text-xs text-muted-foreground">
              Skipped pages without reliable text: {result.skipped}
            </p>
          ) : null}
          {result.text ? (
            <div
              key={result.pages}
              className="custom-scrollbar min-h-32 flex-1 overflow-y-auto px-5 py-4 font-serif text-base leading-relaxed whitespace-pre-wrap break-words"
              tabIndex={0}
            >
              <div className="max-w-[68ch]">{result.text}</div>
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
