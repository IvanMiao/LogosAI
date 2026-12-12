import { useEffect, useState, type RefObject } from 'react';
import type { TextAnchor } from '@/features/anchors';
import type { ParagraphReveal } from './useWorkspaceViewState';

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

export function useSourceAnchorReveal(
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

export function useSourceParagraphReveal(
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
