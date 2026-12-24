import type { ReactElement } from 'react';
import { Key, Settings as SettingsIcon } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { ApiKeySettingsForm } from './ApiKeySettingsForm';
import { useSettingsPage, type UseSettingsPageReturn } from './useSettingsPage';

export function AuthenticatedSettingsPage(): ReactElement {
  const settings = useSettingsPage();
  return <SettingsPage settings={settings} />;
}

interface SettingsPageProps {
  settings: UseSettingsPageReturn;
}

export function SettingsPage({ settings }: SettingsPageProps): ReactElement {
  return (
    <div className="space-y-6">
      <Card className="mx-auto max-w-5xl">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center border-2 border-border bg-secondary text-secondary-foreground shadow-hard-sm">
              <SettingsIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-mono text-xl font-semibold leading-none tracking-tight">Settings</h1>
              <CardDescription className="mt-1 font-sans text-xs">
                Your Gemini key and model.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <section
            aria-labelledby="gemini-settings-heading"
            className="max-w-3xl border-2 border-border bg-card p-5 text-card-foreground shadow-hard"
          >
            <div className="mb-5 flex items-center gap-3">
              <Key className="h-5 w-5" aria-hidden="true" />
              <div>
                <h2 id="gemini-settings-heading" className="font-mono text-base font-bold">
                  Gemini API
                </h2>
                <p className="mt-1 font-sans text-xs text-muted-foreground">
                  Stored encrypted. Never sent back to your browser.
                </p>
              </div>
            </div>
            <ApiKeySettingsForm settings={settings} />
            <p className="mt-4 max-w-[70ch] font-sans text-sm leading-6 text-muted-foreground">
              Gemini receives the full text even when you select a passage. Google may charge for API usage.{' '}
              <a href="/privacy#ai-processing" target="_blank" rel="noopener noreferrer" className="font-bold text-link underline underline-offset-2">
                How AI processing works
              </a>
            </p>
          </section>
        </CardContent>
      </Card>
    </div>
  );
}
