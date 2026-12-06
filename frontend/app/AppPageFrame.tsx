import type { ReactNode } from 'react';
import { Header } from '@/components/Header';
import { SiteFooter } from '@/components/SiteFooter';

interface AppPageFrameProps {
  children: ReactNode;
}

export function AppPageFrame({ children }: AppPageFrameProps) {
  return (
    <div className="p-3 sm:p-4 md:p-8">
      <div className="mx-auto max-w-7xl">
        <Header />
        <main
          id="main-content"
          data-route-focus
          tabIndex={-1}
        >
          {children}
        </main>
        <SiteFooter source="app_chrome" />
      </div>
    </div>
  );
}
