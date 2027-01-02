import type { ReactElement } from 'react';
import { useAuthAttempt } from './useAuthAttempt';
import { BookOpen, Brain, Cloud, ShieldCheck } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { EmailAuthForm } from './EmailAuthForm';
import { SocialAuthButtons } from './SocialAuthButtons';
import { getSafeNextPath, type AuthMode } from './auth-helpers';

interface AuthPageProps {
  mode: AuthMode;
}

export function AuthPage({ mode }: AuthPageProps): ReactElement {
  const auth = useAuth();
  const location = useLocation();
  const nextPath = getSafeNextPath(location.search);

  if (auth.status === 'authenticated') {
    return <Navigate to={nextPath} replace />;
  }

  return <AuthScreen key={mode} mode={mode} nextPath={nextPath} />;
}

function AuthScreen({ mode, nextPath }: AuthPageProps & { nextPath: string }) {
  const attempt = useAuthAttempt();
  const isSignUp = mode === 'sign-up';
  return (
    <div className="flex min-h-dvh flex-col bg-background px-4 py-8 text-foreground sm:px-6 lg:py-12">
      <main
        id="main-content"
        data-route-focus
        tabIndex={-1}
        className="mx-auto grid w-full min-w-0 max-w-5xl flex-1 overflow-hidden border-4 border-border bg-card text-card-foreground shadow-hard-lg lg:grid-cols-[1.05fr_0.95fr]"
      >
        <section className="min-w-0 border-b-4 border-border bg-secondary p-6 text-secondary-foreground lg:border-b-0 lg:border-r-4 lg:p-10">
          <Link to="/" className="inline-flex items-center gap-3 font-brand text-2xl font-black">
            <span className="flex h-11 w-11 items-center justify-center border-2 border-border bg-primary text-primary-foreground shadow-hard-sm">
              <Brain className="h-6 w-6" aria-hidden="true" />
            </span>
            LogosAI
          </Link>
          <div className="mt-12 max-w-md">
            <h1 className="mt-3 break-words font-brand text-4xl font-black leading-tight sm:text-5xl">
              Read deeper.
            </h1>
            <ul className="mt-8 space-y-4 font-sans text-sm leading-6">
              <li className="flex gap-3"><Cloud className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />Your readings, synced across devices.</li>
              <li className="flex gap-3"><BookOpen className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />Notes and analysis, tied to the source.</li>
              <li className="flex gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />Your Gemini key, stored encrypted.</li>
            </ul>
          </div>
        </section>

        <section className="min-w-0 p-6 sm:p-8 lg:p-10" aria-labelledby="auth-heading">
          <h2 id="auth-heading" className="mt-2 font-brand text-3xl font-black">
            {isSignUp ? 'Create an account' : 'Sign in'}
          </h2>
          <p className="mt-2 font-sans text-sm leading-6 text-muted-foreground">
            {isSignUp
              ? 'Save your reading across devices.'
              : 'Return to your texts and notes.'}
          </p>

          <div className="mt-7 space-y-5">
            <SocialAuthButtons callbackURL={nextPath} attempt={attempt} />
            <EmailAuthForm
              mode={mode}
              nextPath={nextPath}
              attempt={attempt}
            />
          </div>

          <p className="mt-4 text-center font-sans text-xs leading-5 text-muted-foreground [&_a]:font-bold [&_a]:underline [&_a]:underline-offset-2">
            By continuing, you agree to our <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Use</a>
            {' '}and acknowledge our <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
          </p>
          <p className="mt-6 text-center font-sans text-sm text-muted-foreground">
            {isSignUp ? 'Already have an account?' : 'New to LogosAI?'}{' '}
            <Link
              to={`${isSignUp ? '/login' : '/register'}?next=${encodeURIComponent(nextPath)}`}
              className="font-bold text-link underline underline-offset-2"
            >
              {isSignUp ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
