import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useReadingWorkspace } from '@/pages/workspace/useReadingWorkspace';
import { useReadingSelection } from '@/pages/workspace/useReadingSelection';

it('discards the pending text when the selection toolbar closes on anchor change', () => {
  const activeDocument = {
    id: 'selection', title: 'Title', text: 'Hello world', sourceType: 'paste' as const,
    createdAt: '2026-01-01', updatedAt: '2026-01-01',
  };
  const { result } = renderHook(() => useReadingSelection({
    store: useReadingWorkspace('selection'), activeDocument,
  }));
  act(() => result.current.showSelectionActions({
    selectedText: 'Hello', startOffset: 0, endOffset: 5,
  }, { top: 1, left: 2 }));
  act(() => result.current.clearActiveAnchor());
  expect(result.current.selectionToolbarPlacement).toBeNull();
  act(() => { expect(result.current.confirmPendingSelection(vi.fn())).toBeNull(); });
});
