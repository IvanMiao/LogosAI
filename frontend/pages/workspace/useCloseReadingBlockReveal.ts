import type { RefObject } from 'react';
import { scrollReadingTarget, useParagraphReveal } from './useParagraphReveal';
import type { ParagraphReveal } from './useWorkspaceViewState';

export function useCloseReadingBlockReveal(
  paneRef: RefObject<HTMLElement | null>,
  request: ParagraphReveal | null,
  onHandled: () => void,
  isStreaming: boolean,
): number | null {
  const highlight = useParagraphReveal({
    paneRef, request, onHandled,
    scroll: (number) => {
      const target = paneRef.current?.querySelector<HTMLElement>(
        `[data-close-reading-block="paragraph"][data-paragraph-number="${number}"]`,
      );
      // Streaming pins the scroll position on each chunk, interrupting smooth scrolling.
      scrollReadingTarget(target, 'start', isStreaming);
    },
  });
  return highlight?.paragraphNumber ?? null;
}
