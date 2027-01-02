import { useEffect, useState, type RefObject } from 'react';
import type { TextAnchor } from '@/features/anchors';
import type { ParagraphReveal } from './useWorkspaceViewState';
import { HIGHLIGHT_DURATION_MS, scrollReadingTarget, useParagraphReveal } from './useParagraphReveal';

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
  } else if (revealedAnchorId && revealedAnchorId !== activeAnchor?.id) {
    setRevealedAnchorId(null);
  }

  useEffect(() => {
    if (!revealedAnchorId) return undefined;
    paneRef.current?.dispatchEvent(new Event('reading-reveal'));
    const scrollTimer = window.setTimeout(() => {
      scrollReadingTarget(articleRef.current?.querySelector<HTMLElement>(
        '[data-active-range="true"], [data-active-source="true"]',
      ), 'center');
    }, 0);
    const highlightTimer = window.setTimeout(() => {
      setRevealedAnchorId((current) => (current === revealedAnchorId ? null : current));
    }, HIGHLIGHT_DURATION_MS);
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
  return useParagraphReveal({
    paneRef, request: paragraphReveal, onHandled: onParagraphRevealHandled,
    scroll: (number) => {
      const target = articleRef.current?.querySelector<HTMLElement>(`[data-paragraph-number="${number}"]`);
      scrollReadingTarget(target, 'start');
    },
  });
}
