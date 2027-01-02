import { useEffect, useRef, useState } from 'react';

type AuthMethod = 'email' | 'google' | 'github';
type Attempt =
  | { status: 'idle' }
  | { status: 'pending'; method: AuthMethod }
  | { status: 'failed'; message: string };

export function useAuthAttempt() {
  const [attempt, setAttempt] = useState<Attempt>({ status: 'idle' });
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, []);

  async function run(method: AuthMethod, submit: (signal: AbortSignal) => Promise<string | void>) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setAttempt({ status: 'pending', method });
    try {
      const message = await submit(controller.signal);
      if (controller.signal.aborted) return;
      setAttempt(message ? { status: 'failed', message } : { status: 'idle' });
    } catch {
      if (!controller.signal.aborted) {
        setAttempt({ status: 'failed', message: 'Unable to reach LogosAI. Check your connection and try again.' });
      }
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  return {
    pending: attempt.status === 'pending' ? attempt.method : null,
    error: attempt.status === 'failed' ? attempt.message : '',
    clearError: () => setAttempt(current => current.status === 'failed' ? { status: 'idle' } : current),
    run,
  };
}

export type AuthAttempt = ReturnType<typeof useAuthAttempt>;
