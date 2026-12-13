import type { ReactElement } from 'react';
import { getFeedbackFormUrl, type FeedbackSource } from '@/features/feedback';

interface SiteFooterProps {
  source: FeedbackSource;
}

export function SiteFooter({ source }: SiteFooterProps): ReactElement {
  return (
    <footer className="mt-8 flex shrink-0 flex-wrap items-center justify-center gap-x-6 border-t-2 border-border px-2 py-3 font-mono text-xs text-muted-foreground [&_a]:py-2 [&_a]:underline-offset-4 [&_a:hover]:underline">
      <a href="/privacy">Privacy</a>
      <a href="/terms">Terms</a>
      <a
        href={getFeedbackFormUrl(source)}
        target="_blank"
        rel="noopener noreferrer"
      >
        Share feedback
      </a>
    </footer>
  );
}
