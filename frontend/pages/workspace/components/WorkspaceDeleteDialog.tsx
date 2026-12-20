import type { ReactElement } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export type WorkspaceDeletionTarget =
  | {
    kind: 'document';
    id: string;
    label: string;
  }
  | {
    kind: 'anchor';
    id: string;
    label: string;
    scope: 'document' | 'paragraph' | 'selection';
    outputCount: number;
  }
  | {
    kind: 'artifact';
    id: string;
    label: string;
  };

interface WorkspaceDeleteDialogProps {
  target: WorkspaceDeletionTarget | null;
  onCancel: () => void;
  onConfirm: () => void;
}

function getDialogCopy(target: WorkspaceDeletionTarget): {
  title: string;
  description: string;
  confirmLabel: string;
} {
  if (target.kind === 'artifact') {
    return {
      title: 'Delete output?',
      description: 'This permanently removes this saved output. The source passage stays saved.',
      confirmLabel: 'Delete output',
    };
  }

  if (target.kind === 'document') {
    return {
      title: 'Delete reading session?',
      description: 'This permanently removes the text, its saved selections, notes, and reading entries.',
      confirmLabel: 'Delete session',
    };
  }

  const sourceLabel = target.scope === 'selection' ? 'selection' : 'Close Reading source';
  if (target.outputCount === 0) {
    return {
      title: `Delete ${sourceLabel}?`,
      description: `This permanently removes this saved ${sourceLabel}.`,
      confirmLabel: target.scope === 'selection' ? 'Delete selection' : 'Delete source',
    };
  }

  const outputSummary = target.outputCount === 1
    ? '1 attached output'
    : `${target.outputCount} attached outputs`;
  return {
    title: `Delete ${sourceLabel}?`,
    description: `This permanently removes this ${sourceLabel} and ${outputSummary}.`,
    confirmLabel: target.scope === 'selection' ? 'Delete selection' : 'Delete source',
  };
}

export function WorkspaceDeleteDialog({
  target,
  onCancel,
  onConfirm,
}: WorkspaceDeleteDialogProps): ReactElement | null {
  if (!target) {
    return null;
  }

  const copy = getDialogCopy(target);
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <DialogContent confirmation className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md gap-5 overflow-y-auto bg-card p-5 shadow-[4px_4px_0px_0px_var(--border)] sm:p-6">
        <DialogHeader className="space-y-0 gap-2 text-start">
          <DialogTitle className="pe-9 text-xl font-bold leading-tight">{copy.title}</DialogTitle>
          <DialogDescription className="font-sans leading-6">
            <span className="mb-2 line-clamp-3 text-base font-semibold text-foreground [overflow-wrap:anywhere]">
              {target.label}
            </span>
            {copy.description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-row flex-wrap justify-end gap-3 border-t border-border/25 pt-4 sm:space-x-0 [&>button]:min-h-11 max-[360px]:[&>button]:w-full">
          <Button
            type="button"
            variant="outline"
            className="bg-card shadow-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-0"
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button type="button" variant="destructive" onClick={onConfirm}>
            <Trash2 className="h-4 w-4" />
            {copy.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
