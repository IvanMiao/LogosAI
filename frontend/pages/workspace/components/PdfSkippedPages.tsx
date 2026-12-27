import { useEffect, useRef, useState, type ReactElement } from 'react';
import { FileSearch, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { pageLabel, type PdfPreviewResult, type PreviewPart } from '@/features/pdf/pdf-selection';

interface PageList {
  file: File;
  pages: number[];
}

export function OriginalPage({ file, page }: { file: File; page: number }): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const controller = new AbortController();
    const { signal } = controller;
    import('@/features/pdf/pdf-reader')
      .then(({ renderPdfPage }) => renderPdfPage(file, page, canvas, signal))
      .then(() => { if (!signal.aborted) setStatus('ready'); })
      .catch(() => { if (!signal.aborted) setStatus('error'); });
    return () => controller.abort();
  }, [file, page]);

  return (
    <div className="custom-scrollbar min-h-0 overflow-auto bg-paper text-paper-foreground">
      {status === 'loading' && <p role="status" className="p-4">Loading page…</p>}
      {status === 'error' && <p role="alert" className="p-4">Could not display this page. Open the original PDF to check it.</p>}
      <canvas ref={ref} hidden={status !== 'ready'} className="w-full" aria-label={`Original PDF page ${page}`} />
    </div>
  );
}

function PageViewer({ file, pages }: PageList): ReactElement {
  const [index, setIndex] = useState(0);
  const page = pages[index];
  return (
    <>
      <DialogTitle className="pe-10">PDF page {page}</DialogTitle>
      <OriginalPage file={file} page={page} key={page} />
      <div className="flex flex-wrap justify-end gap-2">
        {pages.length > 1 && <>
          <Button type="button" size="sm" variant="outline" disabled={!index} onClick={() => setIndex(index - 1)}>Previous</Button>
          <Button type="button" size="sm" variant="outline" disabled={index === pages.length - 1} onClick={() => setIndex(index + 1)}>Next</Button>
        </>}
        <DialogClose asChild><Button type="button" size="sm">Back to preview</Button></DialogClose>
      </div>
    </>
  );
}

function pageName(pages: number[]): string {
  return pages.length === 1 ? `Page ${pages[0]}` : `Pages ${pageLabel(new Set(pages))}`;
}

function ViewPages({ file, pages, inline }: PageList & { inline?: boolean }): ReactElement {
  return (
    <Dialog>
      <DialogTrigger asChild>
        {inline ? (
          <button type="button" className="cursor-pointer font-mono text-xs font-bold underline">
            {pageName(pages)} skipped
          </button>
        ) : (
          <Button type="button" size="sm" variant="outline" className="mt-4 bg-card shadow-none">
            <FileSearch className="size-4" aria-hidden="true" />
            {pages.length === 1 ? `View PDF page ${pages[0]}` : 'View skipped pages'}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] w-[95vw] max-w-3xl grid-rows-[auto_minmax(0,1fr)_auto] p-4">
        <PageViewer file={file} pages={pages} />
      </DialogContent>
    </Dialog>
  );
}

export function PdfSkipNotice({ file, result }: { file: File; result: PdfPreviewResult | null }): ReactElement | null {
  const pages = result?.missing;
  if (!pages?.length) return null;
  return (
    <div className="m-4 mt-1 border-2 border-border bg-warning-subtle p-4 font-sans text-sm text-foreground">
      <div role="status">
        <p className="flex gap-2 font-bold">
          <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
          {pages.length > 6 ? `${pages.length} pages` : pageName(pages)} will be skipped
        </p>
        <p className="mt-2">We couldn’t extract readable text from {pages.length === 1 ? 'this page' : 'these pages'}.
          {result?.pages && result.pageCount <= 6 && ` Your reading will include ${result.pageCount === 1 ? 'page' : 'pages'} ${result.pages}.`}
        </p>
      </div>
      <ViewPages file={file} pages={pages} />
    </div>
  );
}

export function PdfPreviewParts({ file, parts }: { file: File; parts: PreviewPart[] }): ReactElement {
  return (
    <div className="space-y-4">
      {parts.map(({ pages, text }) => text ? (
        <div key={pages[0]}>
          <p className="mb-2 font-mono text-xs font-bold text-muted-foreground">
            PDF {pages.length === 1 ? 'p.' : 'pp.'} {pageLabel(new Set(pages))}
          </p>
          {text}
        </div>
      ) : (
        <div key={pages[0]} className="flex items-center gap-3">
          <span className="flex-1 border-t border-dashed" />
          <ViewPages file={file} pages={pages} inline />
          <span className="flex-1 border-t border-dashed" />
        </div>
      ))}
    </div>
  );
}
