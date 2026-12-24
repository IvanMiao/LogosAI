import { useEffect, type ReactNode } from 'react';
import { Brain } from 'lucide-react';
import { NavLink, Link, useLocation } from 'react-router-dom';

interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

interface LegalDocumentProps {
  title: string;
  introduction: ReactNode;
  sections: LegalSection[];
}

function Contents({ sections }: { sections: LegalSection[] }) {
  const links = (
    <ol className="grid gap-x-5 text-sm sm:grid-cols-2 lg:grid-cols-1">
      {sections.map(({ id, title: label }, index) => (
        <li key={id}>
          <a className="flex gap-2 py-1.5 underline-offset-4 hover:underline" href={`#${id}`}>
            <span className="font-mono text-muted-foreground">{String(index + 1).padStart(2, '0')}</span>
            {label}
          </a>
        </li>
      ))}
    </ol>
  );
  return (
    <nav aria-label="On this page" className="lg:sticky lg:top-6">
      <details className="lg:hidden">
        <summary className="cursor-pointer font-mono text-sm font-bold">On this page</summary>
        {links}
      </details>
      <div className="hidden lg:block">
        <h2 className="mb-3 inline-block bg-secondary px-2 py-1 font-mono text-sm font-bold text-secondary-foreground">On this page</h2>
        {links}
      </div>
    </nav>
  );
}

export function LegalDocument({ title, introduction, sections }: LegalDocumentProps) {
  const { hash } = useLocation();

  // Direct links can arrive before the lazy route has rendered its headings.
  useEffect(() => {
    const target = document.getElementById(hash.slice(1) || 'main-content');
    target?.scrollIntoView?.();
  }, [hash]);

  return (
    <main id="main-content" data-route-focus tabIndex={-1} className="mx-auto min-h-dvh max-w-5xl px-4 py-6 text-foreground sm:px-8 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2 font-brand text-xl font-black">
          <span className="border-2 border-border bg-primary p-1.5 text-primary-foreground shadow-hard-sm">
            <Brain aria-hidden="true" size={22} />
          </span>
          LogosAI
        </Link>
        <nav aria-label="Legal" className="flex gap-4 font-mono text-sm font-bold underline-offset-4 [&_a:hover]:underline [&_a.active]:underline">
          <NavLink to="/privacy">Privacy</NavLink>
          <NavLink to="/terms">Terms</NavLink>
        </nav>
      </header>
      <article className="mt-7 border-2 border-border bg-card p-5 font-sans text-card-foreground shadow-hard sm:p-10">
        <h1 className="font-brand text-3xl font-black tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-2 font-mono text-xs text-muted-foreground">Last updated <time dateTime="2026-12-13">December 13, 2026</time></p>
        <div className="mt-6 max-w-[65ch] space-y-3 text-lg leading-7">{introduction}</div>
        <div className="mt-8 grid items-start gap-8 border-t-2 border-border pt-7 lg:grid-cols-[13rem_1fr]">
          <Contents sections={sections} />
          <div className="min-w-0 max-w-[68ch] space-y-9 leading-7 [overflow-wrap:anywhere] [&_a]:font-semibold [&_a]:text-link [&_a]:underline [&_a]:underline-offset-4 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
            {sections.map(({ id, title: heading, body }) => (
              <section key={id} className="space-y-3">
                <h2 id={id} className="scroll-mt-6 font-brand text-2xl font-black">{heading}</h2>
                {body}
              </section>
            ))}
            <a href="#main-content" className="inline-block text-sm">Back to top ↑</a>
          </div>
        </div>
      </article>
    </main>
  );
}
