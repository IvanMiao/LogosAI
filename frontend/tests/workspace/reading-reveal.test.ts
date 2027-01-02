import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useCloseReadingBlockReveal } from '@/pages/workspace/useCloseReadingBlockReveal';
import { useSourceAnchorReveal, useSourceParagraphReveal } from '@/pages/workspace/useSourceReveal';

afterEach(() => { vi.useRealTimers(); });

it.each(['source', 'analysis'])('consumes each %s jump once even when callback identity changes', kind => {
  vi.useFakeTimers();
  const pane = { current: document.createElement('article') };
  const paragraph = document.createElement('p');
  paragraph.dataset.paragraphNumber = '2';
  paragraph.dataset.closeReadingBlock = 'paragraph';
  paragraph.scrollIntoView = vi.fn();
  pane.current.append(paragraph);
  const handled = vi.fn();
  const request = { paragraphNumber: 2 };
  const useJump = kind === 'source'
    ? () => useSourceParagraphReveal(pane, pane, request, () => handled())?.paragraphNumber ?? null
    : () => useCloseReadingBlockReveal(pane, request, () => handled(), false);
  const { result, rerender } = renderHook(useJump);
  act(() => { vi.advanceTimersByTime(900); });
  rerender();
  act(() => { vi.advanceTimersByTime(901); });
  expect(handled).toHaveBeenCalledOnce();
  expect(paragraph.scrollIntoView).toHaveBeenCalledOnce();
  expect(result.current).toBeNull();
});

it('cancels the older jump and uses the latest streaming mode', () => {
  vi.useFakeTimers();
  const pane = { current: document.createElement('article') };
  const targets = [1, 2].map(number => {
    const node = document.createElement('p');
    node.dataset.paragraphNumber = String(number);
    node.dataset.closeReadingBlock = 'paragraph';
    node.scrollIntoView = vi.fn();
    pane.current.append(node);
    return node;
  });
  const handled = vi.fn();
  const { rerender } = renderHook(({ request, streaming }) =>
    useCloseReadingBlockReveal(pane, request, handled, streaming),
  { initialProps: { request: { paragraphNumber: 1 }, streaming: false } });
  const request = { paragraphNumber: 2 };
  rerender({ request, streaming: false });
  rerender({ request, streaming: true });
  act(() => { vi.advanceTimersByTime(1); });
  expect(targets[0].scrollIntoView).not.toHaveBeenCalled();
  expect(targets[1].scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
});

it('cancels a pending source jump when the active anchor changes', () => {
  vi.useFakeTimers();
  const pane = { current: document.createElement('article') };
  const target = document.createElement('mark');
  target.dataset.activeRange = 'true';
  target.scrollIntoView = vi.fn();
  pane.current.append(target);
  const anchor = {
    id: 'first', documentId: 'reading', scope: 'selection' as const, quote: 'text',
    quoteHash: 'hash', startOffset: 0, endOffset: 4, createdAt: '2026-01-01',
  };
  const { result, rerender } = renderHook(({ id, request }) =>
    useSourceAnchorReveal(pane, pane, { ...anchor, id }, request),
  { initialProps: { id: 'first', request: 0 } });
  rerender({ id: 'first', request: 1 });
  rerender({ id: 'second', request: 1 });
  act(() => { vi.advanceTimersByTime(1); });
  expect(target.scrollIntoView).not.toHaveBeenCalled();
  expect(result.current).toBeNull();
});
