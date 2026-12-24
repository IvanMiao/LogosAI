import { useRef, type ReactElement } from 'react';
import { useSourceAnchorReveal, useSourceParagraphReveal } from '../useSourceReveal';
import { useReadingScroll } from '../useReadingScroll';
import { Brain } from 'lucide-react';
import { SelectionToolbar } from './SelectionToolbar';
import {
  getSelectionOffsets,
  type AnchorSkill,
  type TextAnchor,
} from '@/features/anchors';
import type { ReaderPreferences, WorkspaceDocument } from '@/features/reading';
import { cn } from '@/utils/class-name';
import {
  splitDocumentParagraphsWithOffsets,
  type DocumentParagraph,
} from '@/features/reading/reading-core';
import { getReaderFontClassName } from '../reading-typography';
import type { ParagraphReveal } from '../useWorkspaceViewState';
import type {
  AnchorMarkStatus,
  PendingSelection,
  SelectionToolbarPlacement,
} from '../workspace-types';

interface ReadingSurfaceProps {
  activeDocument: WorkspaceDocument;
  preferences: ReaderPreferences;
  isIndependentScroll?: boolean;
  sourceRevealRequest?: number;
  paragraphReveal?: ParagraphReveal | null;
  onParagraphRevealHandled?: () => void;
  /** Paragraph numbers that have a block in the shown Close Reading. */
  closeReadingParagraphNumbers?: number[];
  onShowParagraphReading?: (paragraphNumber: number) => void;
  activeAnchor: TextAnchor | null;
  anchors: TextAnchor[];
  anchorMarkStatusById: Record<string, AnchorMarkStatus>;
  selectionToolbarPlacement: SelectionToolbarPlacement | null;
  onShowSelectionActions: (
    selection: PendingSelection,
    placement: SelectionToolbarPlacement,
  ) => void;
  onDismissSelectionToolbar: () => void;
  onRunSkill: (skill: AnchorSkill) => void;
  onStartNote: () => void;
  onSelectAnchor: (anchorId: string) => void;
  onExplainParagraph: (paragraph: DocumentParagraph) => Promise<void>;
}

interface AnchorMarkProps {
  anchor: TextAnchor;
  status: AnchorMarkStatus;
  onSelectAnchor: (anchorId: string) => void;
}

function getAnchorMarkClassName(status: AnchorMarkStatus): string {
  if (status === 'active') {
    return 'bg-primary';
  }

  if (status === 'draft') {
    return 'bg-accent';
  }

  return 'bg-secondary';
}

function isAnchorStartInParagraph(
  activeAnchor: TextAnchor | null,
  paragraph: DocumentParagraph,
): boolean {
  if (!activeAnchor) {
    return false;
  }

  return activeAnchor.startOffset >= paragraph.startOffset
    && activeAnchor.startOffset < paragraph.endOffset;
}

function renderParagraphText(
  paragraph: DocumentParagraph,
  activeAnchor: TextAnchor | null,
): ReactElement | string {
  if (!activeAnchor || activeAnchor.scope === 'document') {
    return paragraph.text;
  }

  const rangeStart = Math.max(activeAnchor.startOffset, paragraph.startOffset);
  const rangeEnd = Math.min(activeAnchor.endOffset, paragraph.endOffset);
  if (rangeStart >= rangeEnd) {
    return paragraph.text;
  }

  const localStart = rangeStart - paragraph.startOffset;
  const localEnd = rangeEnd - paragraph.startOffset;
  return (
    <>
      {paragraph.text.slice(0, localStart)}
      <mark
        data-active-range="true"
        className="scroll-mt-40 bg-primary/35 text-inherit outline outline-2 outline-offset-2 outline-border"
      >
        {paragraph.text.slice(localStart, localEnd)}
      </mark>
      {paragraph.text.slice(localEnd)}
    </>
  );
}

function AnchorMark({
  anchor,
  status,
  onSelectAnchor,
}: AnchorMarkProps): ReactElement {
  const scopeLabel = anchor.scope === 'document' ? 'document source' : anchor.scope;

  return (
    <button
      type="button"
      aria-label={`Open ${status} ${scopeLabel}`}
      title={`${status} ${scopeLabel}`}
      onClick={() => onSelectAnchor(anchor.id)}
      className={cn(
        'h-4 w-4 border-2 border-border shadow-hard-sm transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        getAnchorMarkClassName(status),
      )}
    />
  );
}

interface ParagraphActionsProps extends Pick<
  ReadingSurfaceProps, 'onShowParagraphReading' | 'anchorMarkStatusById' | 'onSelectAnchor'
> {
  paragraphNumber: number;
  paragraphAnchors: TextAnchor[];
  onExplainParagraph: () => Promise<void>;
}

function ParagraphActions({
  paragraphNumber, paragraphAnchors, anchorMarkStatusById,
  onExplainParagraph, onShowParagraphReading, onSelectAnchor,
}: ParagraphActionsProps) {
  return (
    <div className="flex flex-col items-center gap-2 pt-1">
      {onShowParagraphReading ? (
        <button
          type="button"
          aria-label={`Show Close Reading of paragraph ${paragraphNumber}`}
          title="Show in Close Reading"
          onClick={() => onShowParagraphReading(paragraphNumber)}
          // The number is drawn by CSS so that it never becomes part of a
          // text selection spanning several paragraphs.
          data-paragraph-label={paragraphNumber}
          className="min-h-6 w-full select-none before:content-[attr(data-paragraph-label)] font-mono text-[10px] font-black leading-none text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      ) : null}
      <button
        type="button"
        aria-label="Explain paragraph"
        title="Explain paragraph"
        onClick={() => {
          onExplainParagraph().catch(() => undefined);
        }}
        className="hidden h-6 w-6 cursor-pointer items-center justify-center border-2 border-border bg-background text-foreground opacity-0 shadow-hard-sm transition-opacity hover:bg-primary hover:text-primary-foreground focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 group-focus-within:opacity-100 lg:flex"
      >
        <Brain className="h-3 w-3" />
      </button>
      {paragraphAnchors.map((anchor) => (
        <AnchorMark
          key={anchor.id}
          anchor={anchor}
          status={anchorMarkStatusById[anchor.id] ?? 'saved'}
          onSelectAnchor={onSelectAnchor}
        />
      ))}
    </div>
  );
}

function showTextSelection(
  article: HTMLElement | null,
  onShowSelectionActions: ReadingSurfaceProps['onShowSelectionActions'],
): void {
  const selection = window.getSelection();
  const selectedText = selection?.toString() ?? '';
  if (!selection || selection.rangeCount === 0 || !selectedText.trim()) {
    return;
  }

  const range = selection.getRangeAt(0);
  if (!article?.contains(range.commonAncestorContainer)) {
    return;
  }

  const offsets = getSelectionOffsets(range);
  if (!offsets) {
    return;
  }

  const rect = range.getBoundingClientRect();
  onShowSelectionActions(
    { selectedText, ...offsets },
    {
      top: Math.max(56, rect.top - 8),
      left: Math.max(12, Math.min(rect.left, window.innerWidth - 260)),
    },
  );
}

export function ReadingSurface({
  activeDocument,
  preferences,
  isIndependentScroll = false,
  sourceRevealRequest = 0,
  paragraphReveal = null,
  onParagraphRevealHandled,
  closeReadingParagraphNumbers,
  onShowParagraphReading,
  activeAnchor,
  anchors,
  anchorMarkStatusById,
  selectionToolbarPlacement,
  onShowSelectionActions,
  onDismissSelectionToolbar,
  onRunSkill,
  onStartNote,
  onSelectAnchor,
  onExplainParagraph,
}: ReadingSurfaceProps): ReactElement {
  const paneRef = useReadingScroll('source');
  const articleRef = useRef<HTMLElement | null>(null);
  const revealedAnchorId = useSourceAnchorReveal(
    paneRef,
    articleRef,
    activeAnchor,
    sourceRevealRequest,
  );
  const revealedParagraph = useSourceParagraphReveal(
    paneRef,
    articleRef,
    paragraphReveal,
    onParagraphRevealHandled,
  );
  const paragraphs = splitDocumentParagraphsWithOffsets(activeDocument.text);
  const fontClassName = getReaderFontClassName(preferences.fontFamily);

  const handleSelection = () => showTextSelection(articleRef.current, onShowSelectionActions);

  return (
    <section
      ref={paneRef}
      aria-label="Reading surface"
      className={cn(
        'reader-surface bg-paper text-paper-foreground px-5 py-8 sm:px-7 sm:py-10 lg:px-9',
        isIndependentScroll
          ? 'h-full min-h-0 overflow-y-auto'
          : 'min-h-[calc(100vh-7rem)]',
      )}
    >
      <article
        ref={articleRef}
        className={cn('mx-auto', fontClassName)}
        style={{
          fontSize: `${preferences.fontSize}px`,
          lineHeight: preferences.lineSpacing,
          maxWidth: `min(${preferences.lineWidth}px, 68ch)`,
        }}
        onMouseUp={handleSelection}
        onKeyUp={handleSelection}
      >
        {paragraphs.map((paragraph, index) => {
          const isActiveSource = isAnchorStartInParagraph(activeAnchor, paragraph);
          const isRevealedSource = (isActiveSource && revealedAnchorId === activeAnchor?.id)
            || revealedParagraph?.paragraphNumber === index + 1;
          const paragraphAnchors = anchors.filter((anchor) => (
            anchor.startOffset >= paragraph.startOffset && anchor.startOffset < paragraph.endOffset
          ));

          return (
            <div
              key={`${activeDocument.id}-${index}`}
              data-active-source={isActiveSource ? 'true' : undefined}
              data-paragraph-number={index + 1}
              className={cn(
                'group grid scroll-mt-36 grid-cols-[1rem_minmax(0,1fr)] gap-2 border-s-4 border-s-transparent transition-colors duration-300 lg:grid-cols-[1.5rem_minmax(0,1fr)] lg:gap-3',
                isRevealedSource ? 'border-l-secondary bg-info-subtle' : '',
              )}
            >
              <ParagraphActions
                paragraphNumber={index + 1}
                onShowParagraphReading={closeReadingParagraphNumbers?.includes(index + 1) ? onShowParagraphReading : undefined}
                onExplainParagraph={() => onExplainParagraph(paragraph)}
                paragraphAnchors={paragraphAnchors}
                anchorMarkStatusById={anchorMarkStatusById}
                onSelectAnchor={onSelectAnchor}
              />
              <p
                data-reading-block
                data-paragraph-start={paragraph.startOffset}
                className="mb-[1em] whitespace-pre-wrap"
              >
                {renderParagraphText(paragraph, activeAnchor)}
              </p>
            </div>
          );
        })}
      </article>
      <SelectionToolbar
        placement={selectionToolbarPlacement}
        onDismiss={onDismissSelectionToolbar}
        onRunSkill={onRunSkill}
        onStartNote={onStartNote}
      />
    </section>
  );
}
