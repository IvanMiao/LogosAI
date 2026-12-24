import { Card } from '@/components/ui/card';
import { useEffect, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import type { AnchorSkill } from '@/features/anchors';
import type { SelectionToolbarPlacement } from '../workspace-types';

interface SelectionToolbarProps {
  placement: SelectionToolbarPlacement | null;
  onRunSkill: (skill: AnchorSkill) => void;
  onDismiss: () => void;
  onStartNote: () => void;
}

function useDismissSelectionToolbar(placement: SelectionToolbarPlacement | null, onDismiss: () => void) {
  useEffect(() => {
    if (!placement) {
      return undefined;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-selection-actions="true"]')) {
        return;
      }
      onDismiss();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onDismiss();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onDismiss, placement]);
}

export function SelectionToolbar({
  placement,
  onDismiss,
  onRunSkill,
  onStartNote,
}: SelectionToolbarProps): ReactElement | null {
  useDismissSelectionToolbar(placement, onDismiss);
  if (!placement) {
    return null;
  }

  const actions = (
    <>
      <Button type="button" size="sm" onClick={() => onRunSkill('explain')}>Explain</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => onRunSkill('translate')}>Translate</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => onRunSkill('vocab')}>Vocab</Button>
      <Button type="button" size="sm" variant="secondary" onClick={onStartNote}>Note</Button>
    </>
  );
  return (
    <>
      <Card
        data-selection-actions="true"
        className="fixed z-40 hidden -translate-y-full gap-1 bg-surface-chrome p-1 text-surface-chrome-foreground sm:flex"
        style={{ top: placement.top, left: placement.left }}
        role="toolbar"
        aria-label="Selection actions"
      >
        {actions}
      </Card>
      <div
        data-selection-actions="true"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 gap-1 border-t-2 border-border bg-surface-chrome p-2 text-surface-chrome-foreground sm:hidden"
        role="toolbar"
        aria-label="Selection actions"
      >
        {actions}
      </div>
    </>
  );
}
