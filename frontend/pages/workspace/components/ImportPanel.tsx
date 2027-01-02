import type { PdfImport } from '@/features/pdf/pdf-selection';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type ReactElement } from 'react';
import { FileUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/class-name';
import type { ImportState } from '../workspace-types';
import { PdfPanel } from './PdfPanel';

interface ImportPanelProps {
  importState: ImportState;
  onPasteTextChange: (text: string) => void;
  onSessionTitleChange: (title: string) => void;
  onImportPastedText: () => void;
  onImportPdf: (selection: PdfImport) => void;
  onImportTextFile: (file: File | null, signal?: AbortSignal) => Promise<void>;
}

function isPdfFile(file: File): boolean {
  return /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
}

function ImportFields({
  importState,
  onPasteTextChange,
  onSessionTitleChange,
}: Pick<ImportPanelProps, 'importState' | 'onPasteTextChange' | 'onSessionTitleChange'>): ReactElement {
  return (
    <>
      <label htmlFor="workspace-paste-text" className="mt-5 block text-sm font-black">
        Source text
      </label>
      <Textarea
        id="workspace-paste-text"
        value={importState.pasteText}
        onChange={(event) => onPasteTextChange(event.target.value)}
        placeholder="Paste source text here..."
        rows={6}
        className="mt-2"
      />
      <label htmlFor="workspace-session-title" className="mt-5 block text-sm font-black">
        Session title <span className="font-normal text-muted-foreground">(optional)</span>
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          id="workspace-session-title"
          value={importState.sessionTitle}
          maxLength={160}
          onChange={(event) => onSessionTitleChange(event.target.value)}
          placeholder="Defaults to the file name or first line"
          className="flex-1"
        />
        <Button type="submit" className="h-11 shrink-0" disabled={!importState.pasteText.trim()}>
          Start reading
        </Button>
      </div>
    </>
  );
}

export function ImportPanel(props: ImportPanelProps): ReactElement {
  const { importState, onImportPastedText, onImportTextFile } = props;
  const [pdf, setPdf] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pendingText = useRef<AbortController | null>(null);
  useEffect(() => () => pendingText.current?.abort(), []);

  const openSelectedFile = (file: File | undefined) => {
    if (!file) return;
    pendingText.current?.abort();
    setFileError('');
    if (isPdfFile(file)) {
      setPdf(file);
      return;
    }
    const controller = new AbortController();
    pendingText.current = controller;
    onImportTextFile(file, controller.signal).catch(() => {
      if (controller.signal.aborted) return;
      setFileError('Could not open this file. Try opening it again.');
    });
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    openSelectedFile(file);
  };

  const handleDragEnter = (event: DragEvent<HTMLFormElement>) => {
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLFormElement>) => {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLFormElement>) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    openSelectedFile(event.dataTransfer.files[0]);
  };

  if (pdf) {
    return (
      <PdfPanel
        key={`${pdf.name}:${pdf.size}:${pdf.lastModified}`}
        file={pdf}
        onBack={() => setPdf(null)}
        onChangeFile={setPdf}
        onImport={props.onImportPdf}
        title={importState.sessionTitle}
        onTitleChange={props.onSessionTitleChange}
      />
    );
  }

  const errorMessage = fileError || importState.importError;
  return (
    <section aria-labelledby="import-heading" className="px-4 py-8 sm:py-12">
      <form
        className={cn(
          'mx-auto max-w-3xl border-2 border-border bg-card p-5 text-card-foreground shadow-hard sm:p-8',
          isDragging ? 'bg-info-subtle' : '',
        )}
        onDragEnter={handleDragEnter}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onSubmit={(event) => {
          event.preventDefault();
          pendingText.current?.abort();
          onImportPastedText();
        }}
      >
        <h1 id="import-heading" className="text-2xl font-black">Start with a text</h1>
        <div
          className={cn(
            'mt-4 flex flex-wrap items-center justify-between gap-3 border-2 border-dashed border-border px-4 py-3',
            isDragging ? 'bg-info-subtle text-foreground' : 'bg-surface-chrome text-surface-chrome-foreground',
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5 font-sans text-sm font-semibold">
            <FileUp className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Drop .pdf, .md, or .txt</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-card shadow-none"
            onClick={() => fileInputRef.current?.click()}
          >
            Open file
          </Button>
        </div>
        <ImportFields
          importState={importState}
          onPasteTextChange={props.onPasteTextChange}
          onSessionTitleChange={props.onSessionTitleChange}
        />
        {errorMessage ? (
          <div role="alert" className="mt-5 border-2 border-border bg-danger-subtle p-3 font-sans text-sm text-foreground">
            <p className="font-bold text-error-foreground">{errorMessage}</p>
            <p className="mt-1 text-muted-foreground">Your pasted text and title are still here.</p>
          </div>
        ) : null}
        <input
          ref={fileInputRef}
          type="file"
          aria-label="Open text file"
          accept=".txt,.md,.pdf,application/pdf,text/plain,text/markdown"
          hidden
          onChange={handleFileChange}
        />
      </form>
    </section>
  );
}
