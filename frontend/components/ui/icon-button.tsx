import type { ComponentProps, ReactElement } from 'react';
import { cn } from '@/utils/class-name';

interface IconButtonProps extends ComponentProps<'button'> {
  'aria-label': string;
  children: ReactElement;
  tone?: 'neutral' | 'destructive';
}

export function IconButton({
  children, className, tone = 'neutral', ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      title={props['aria-label']}
      className={cn(
        'group/icon inline-flex size-11 shrink-0 cursor-pointer touch-manipulation items-center justify-center',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current disabled:cursor-not-allowed disabled:opacity-50',
        tone === 'destructive' && 'text-error-foreground',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none inline-flex size-9 items-center justify-center border border-transparent [&_svg]:size-5',
          'group-enabled/icon:group-hover/icon:border-current group-enabled/icon:group-active/icon:bg-muted',
          'group-data-[state=open]/icon:border-current group-data-[state=open]/icon:bg-muted',
        )}
      >
        {children}
      </span>
    </button>
  );
}
