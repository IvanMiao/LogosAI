import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useReadingScroll } from '../useReadingScroll';
import { Brain } from 'lucide-react';
import { Button } from '@/components/ui/button';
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

interface SelectionToolbarProps {
  placement: SelectionToolbarPlacement | null;
  onRunSkill: (skill: AnchorSkill) => void;
  onStartNote: () => void;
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

function scrollSourceIntoView(
  source: HTMLElement | null | undefined,
  block: ScrollLogicalPosition,
): void {
  const prefersReducedMotion = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches ?? false;
  source?.scrollIntoView?.({
    behavior: prefersReducedMotion ? 'auto' : 'smooth',
    block,
  });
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
        'h-4 w-4 border-2 border-border shadow-[2px_2px_0px_0px_var(--border)] transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        getAnchorMarkClassName(status),
      )}
    />
  );
}

function SelectionToolbar({
  placement,
  onRunSkill,
  onStartNote,
}: SelectionToolbarProps): ReactElement | null {
  if (!placement) {
    return null;
  }

  return (
    <>
      <div
        data-selection-actions="true"
        className="fixed z-40 hidden -translate-y-full gap-1 border-2 border-border bg-card p-1 shadow-[4px_4px_0px_0px_var(--border)] sm:flex"
        style={{ top: placement.top, left: placement.left }}
        role="toolbar"
        aria-label="Selection actions"
      >
        <Button type="button" size="sm" onClick={() => onRunSkill('explain')}>Explain</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onRunSkill('translate')}>Translate</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onRunSkill('vocab')}>Vocab</Button>
        <Button type="button" size="sm" variant="secondary" onClick={onStartNote}>Note</Button>
      </div>
      <div
        data-selection-actions="true"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 gap-1 border-t-2 border-border bg-card p-2 shadow-[0_-4px_0px_0px_var(--border)] sm:hidden"
        role="toolbar"
        aria-label="Selection actions"
      >
        <Button type="button" size="sm" onClick={() => onRunSkill('explain')}>Explain</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onRunSkill('translate')}>Translate</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onRunSkill('vocab')}>Vocab</Button>
        <Button type="button" size="sm" variant="secondary" onClick={onStartNote}>Note</Button>
      </div>
    </>
  );
}

export function ReadingSurface({
  activeDocument,
  preferences,
  isIndependentScroll = false,
  sourceRevealRequest = 0,
  paragraphReveal = null,
  onParagraphRevealHandled,
  closeReadingParagraphNumbers = [],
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

  useEffect(() => {
    if (!selectionToolbarPlacement) {
      return undefined;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-selection-actions="true"]')) {
        return;
      }
      onDismissSelectionToolbar();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onDismissSelectionToolbar();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onDismissSelectionToolbar, selectionToolbarPlacement]);

  const handleSelection = () => {
    const selection = window.getSelection();
    const selectedText = selection?.toString() ?? '';
    if (!selection || selection.rangeCount === 0 || !selectedText.trim()) {
      return;
    }

    const range = selection.getRangeAt(0);
    if (!articleRef.current?.contains(range.commonAncestorContainer)) {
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
  };

  return (
    <section
      ref={paneRef}
      aria-label="Reading surface"
      className={cn(
        'reader-surface bg-[#fbfbf8] px-5 py-8 sm:px-7 sm:py-10 lg:px-9',
        isIndependentScroll
          ? 'h-full min-h-0 overflow-y-auto'
          : 'min-h-[calc(100vh-7rem)]',
      )}
    >
      <article
        ref={articleRef}
        className={cn('mx-auto text-[#171717]', fontClassName)}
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
                isRevealedSource ? 'border-l-secondary bg-secondary/10' : '',
              )}
            >
              <div className="flex flex-col items-center gap-2 pt-1">
                {onShowParagraphReading && closeReadingParagraphNumbers.includes(index + 1) ? (
                  <button
                    type="button"
                    aria-label={`Show Close Reading of paragraph ${index + 1}`}
                    title="Show in Close Reading"
                    onClick={() => onShowParagraphReading(index + 1)}
                    // The number is drawn by CSS so that it never becomes part of a
                    // text selection spanning several paragraphs.
                    data-paragraph-label={index + 1}
                    className="min-h-6 w-full select-none before:content-[attr(data-paragraph-label)] font-mono text-[10px] font-black leading-none text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                ) : null}
                <button
                  type="button"
                  aria-label="Explain paragraph"
                  title="Explain paragraph"
                  onClick={() => {
                    void onExplainParagraph(paragraph);
                  }}
                  className="hidden h-6 w-6 items-center justify-center border-2 border-border bg-background opacity-0 shadow-[2px_2px_0px_0px_var(--border)] transition-opacity hover:bg-primary focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 group-focus-within:opacity-100 lg:flex"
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
        onRunSkill={onRunSkill}
        onStartNote={onStartNote}
      />
    </section>
  );
}

function useSourceAnchorReveal(
  paneRef: RefObject<HTMLElement | null>,
  articleRef: RefObject<HTMLElement | null>,
  activeAnchor: TextAnchor | null,
  sourceRevealRequest: number,
): string | null {
  const [prevRequest, setPrevRequest] = useState(sourceRevealRequest);
  const [revealedAnchorId, setRevealedAnchorId] = useState<string | null>(null);
  if (sourceRevealRequest !== prevRequest) {
    setPrevRequest(sourceRevealRequest);
    setRevealedAnchorId(sourceRevealRequest > 0 && activeAnchor ? activeAnchor.id : null);
  }

  useEffect(() => {
    if (!revealedAnchorId) return undefined;
    paneRef.current?.dispatchEvent(new Event('reading-reveal'));
    const scrollTimer = window.setTimeout(() => {
      scrollSourceIntoView(articleRef.current?.querySelector<HTMLElement>(
        '[data-active-range="true"], [data-active-source="true"]',
      ), 'center');
    }, 0);
    const highlightTimer = window.setTimeout(() => {
      setRevealedAnchorId((current) => (current === revealedAnchorId ? null : current));
    }, 1800);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(highlightTimer);
    };
  }, [articleRef, paneRef, revealedAnchorId, sourceRevealRequest]);

  return revealedAnchorId;
}

function useSourceParagraphReveal(
  paneRef: RefObject<HTMLElement | null>,
  articleRef: RefObject<HTMLElement | null>,
  paragraphReveal: ParagraphReveal | null,
  onParagraphRevealHandled?: () => void,
): ParagraphReveal | null {
  const [prevReveal, setPrevReveal] = useState<ParagraphReveal | null>(null);
  const [revealedParagraph, setRevealedParagraph] = useState<ParagraphReveal | null>(null);
  if (paragraphReveal !== prevReveal) {
    setPrevReveal(paragraphReveal);
    if (paragraphReveal) setRevealedParagraph(paragraphReveal);
  }

  useEffect(() => {
    if (!revealedParagraph) return undefined;
    onParagraphRevealHandled?.();
    paneRef.current?.dispatchEvent(new Event('reading-reveal'));
    const { paragraphNumber } = revealedParagraph;
    const scrollTimer = window.setTimeout(() => {
      scrollSourceIntoView(articleRef.current?.querySelector<HTMLElement>(
        `[data-paragraph-number="${paragraphNumber}"]`,
      ), 'start');
    }, 0);
    const highlightTimer = window.setTimeout(() => {
      setRevealedParagraph((current) => (current === revealedParagraph ? null : current));
    }, 1800);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(highlightTimer);
    };
  }, [articleRef, onParagraphRevealHandled, paneRef, revealedParagraph]);

  return revealedParagraph;
}
