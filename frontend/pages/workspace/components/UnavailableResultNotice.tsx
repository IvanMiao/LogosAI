import { useEffect, useState, type ReactElement } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';

interface UnavailableResultNoticeProps {
  onDismiss: () => void;
  onOpenHistory: () => void;
}

export function UnavailableResultNotice({ onDismiss, onOpenHistory }: UnavailableResultNoticeProps): ReactElement {
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  useEffect(() => {
    if (isHovered || hasFocus) return;
    const timeout = window.setTimeout(onDismiss, 8000);
    return () => window.clearTimeout(timeout);
  }, [hasFocus, isHovered, onDismiss]);

  return (
    <div
      className="absolute inset-x-3 bottom-3 z-30 mx-auto flex max-w-lg flex-wrap items-center gap-x-2 border-2 border-border bg-card p-3 shadow-[4px_4px_0px_0px_var(--border)]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setHasFocus(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHasFocus(false);
      }}
    >
      <p role="status" className="min-w-0 flex-1 text-sm">This saved result is no longer available.</p>
      <IconButton aria-label="Dismiss unavailable result notice" onClick={onDismiss}>
        <X />
      </IconButton>
      <Button type="button" variant="link" className="min-h-11 px-0" onClick={onOpenHistory}>
        Open History
      </Button>
    </div>
  );
}
