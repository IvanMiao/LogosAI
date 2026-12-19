import { Button } from '@/components/ui/button';

export function AppErrorFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <section className="max-w-md space-y-4 text-center" role="alert">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">
          Request bodies and your Gemini key are excluded from the error report.
        </p>
        <Button type="button" onClick={() => window.location.reload()}>
          Reload LogosAI
        </Button>
      </section>
    </main>
  );
}
