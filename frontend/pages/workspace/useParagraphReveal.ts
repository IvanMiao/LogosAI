import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';
import type { ParagraphReveal } from './useWorkspaceViewState';

export const HIGHLIGHT_DURATION_MS = 1800;

export function scrollReadingTarget(
  target: HTMLElement | null | undefined,
  block: ScrollLogicalPosition,
  streaming = false,
): void {
  const instant = streaming || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  target?.scrollIntoView?.({ behavior: instant ? 'auto' : 'smooth', block });
}

interface RevealOptions {
  paneRef: RefObject<HTMLElement | null>;
  request: ParagraphReveal | null;
  onHandled?: () => void;
  scroll: (number: number) => void;
}

export function useParagraphReveal({ paneRef, request, onHandled, scroll }: RevealOptions) {
  // The parent clears a consumed request immediately. Keep its highlight until expiry.
  const [last, setLast] = useState<ParagraphReveal | null>(null);
  const [highlight, setHighlight] = useState<ParagraphReveal | null>(null);
  if (request && request !== last) {
    setLast(request);
    setHighlight(request);
  }

  const handled = useRef<ParagraphReveal | null>(null);
  const acknowledge = useEffectEvent(() => onHandled?.());
  const jump = useEffectEvent(scroll);
  useEffect(() => {
    if (!highlight) return;
    if (handled.current !== highlight) {
      handled.current = highlight;
      paneRef.current?.dispatchEvent(new Event('reading-reveal'));
      acknowledge();
    }
    const timer = window.setTimeout(() => jump(highlight.paragraphNumber), 0);
    const expiry = window.setTimeout(() => {
      setHighlight(current => current === highlight ? null : current);
    }, HIGHLIGHT_DURATION_MS);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(expiry);
    };
  }, [highlight, paneRef]);
  return highlight;
}
