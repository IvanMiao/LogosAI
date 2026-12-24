import { Card } from '@/components/ui/card';
import { lazy, Suspense, type ReactElement } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { RequireAuth } from '@/features/auth';
import { LandingPage } from '@/pages/landing';
import { AppLayout } from './AppLayout';
import { AppPageFrame } from './AppPageFrame';
import { RouteAccessibility } from './RouteAccessibility';

const PrivacyPage = lazy(() => import('@/pages/legal/PrivacyPage'));
const TermsPage = lazy(() => import('@/pages/legal/TermsPage'));
const AuthPage = lazy(async () => {
  const module = await import('@/pages/auth');
  return { default: module.AuthPage };
});
const AuthenticatedWorkspacePage = lazy(async () => {
  const module = await import('@/pages/workspace');
  return { default: module.AuthenticatedWorkspacePage };
});
const AuthenticatedSettingsPage = lazy(async () => {
  const module = await import('@/pages/settings');
  return { default: module.AuthenticatedSettingsPage };
});
const AboutPage = lazy(async () => {
  const module = await import('@/pages/about');
  return { default: module.AboutPage };
});

function RouteLoadingState(): ReactElement {
  return (
    <main
      id="main-content"
      data-route-focus
      tabIndex={-1}
      className="flex min-h-dvh items-center justify-center bg-background p-6"
    >
      <Card role="status" className="flex items-center gap-3 p-4 font-mono font-bold">
        <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
        Opening LogosAI…
      </Card>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <a
        href="#main-content"
        className="sr-only fixed left-3 top-3 z-50 border-2 border-border bg-card p-3 font-mono font-bold text-card-foreground shadow-hard focus:not-sr-only"
      >
        Skip to main content
      </a>
      <RouteAccessibility />
      <Suspense fallback={<RouteLoadingState />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/login" element={<AuthPage mode="sign-in" />} />
          <Route path="/register" element={<AuthPage mode="sign-up" />} />
          <Route element={<RequireAuth />}>
            <Route path="/app" element={<AppLayout />}>
              <Route index element={<AuthenticatedWorkspacePage />} />
              <Route path="readings/:documentId" element={<AuthenticatedWorkspacePage />} />
              <Route path="new" element={<AuthenticatedWorkspacePage />} />
              <Route
                path="settings"
                element={(
                  <AppPageFrame>
                    <AuthenticatedSettingsPage />
                  </AppPageFrame>
                )}
              />
              <Route
                path="about"
                element={(
                  <AppPageFrame>
                    <AboutPage />
                  </AppPageFrame>
                )}
              />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
