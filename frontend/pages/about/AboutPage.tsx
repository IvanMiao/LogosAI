import type { ReactElement } from 'react';
import { Brain, Code, ExternalLink, Info, Layers, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { cn } from '@/utils/class-name';

const STACK_GROUPS = [
  { label: 'Frontend', items: ['React', 'Vite', 'TypeScript', 'Tailwind CSS'] },
  { label: 'App & data', items: ['Cloudflare Workers', 'Hono', 'Better Auth', 'D1'] },
  { label: 'AI backend', items: ['TypeScript', 'Zod', 'Gemini API'] },
];

function StackBadges(): ReactElement {
  return (
    <div className="space-y-3">
      {STACK_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-2 font-mono text-xs font-bold text-muted-foreground">
            {group.label}
          </p>
          <div className="flex flex-wrap gap-2">
            {group.items.map((item) => (
              <Badge
                key={item}
                variant="outline"
              >
                {item}
              </Badge>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function AboutSection({
  icon: Icon,
  iconClassName,
  iconColorClassName,
  title,
  children,
}: {
  icon: LucideIcon;
  iconClassName: string;
  iconColorClassName: string;
  title: string;
  children: ReactElement;
}): ReactElement {
  return (
    <section className="flex items-start gap-4">
      <div className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center border-2 border-border shadow-hard-sm',
        iconClassName,
      )}>
        <Icon className={cn('h-5 w-5', iconColorClassName)} aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="mb-2 font-mono text-base font-bold text-foreground">{title}</h2>
        {children}
      </div>
    </section>
  );
}

export function AboutPage(): ReactElement {
  return (
    <div className="space-y-6">
      <Card className="mx-auto max-w-3xl">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center border-2 border-border bg-secondary text-secondary-foreground shadow-hard-sm">
              <Info className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-mono text-xl font-semibold leading-none tracking-tight text-foreground">
                SYSTEM_MANIFEST
              </h1>
              <CardDescription className="mt-0.5 font-mono text-xs">
                DEEP_TEXT_ANALYSIS_ENGINE
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <AboutSection
            icon={Brain}
            iconClassName="bg-primary"
            iconColorClassName="text-primary-foreground"
            title="OPERATIONAL_SCOPE"
          >
            <div className="space-y-3">
              <p className="max-w-[72ch] text-sm leading-6 text-muted-foreground">
                Deconstructs syntax. Decodes rhetoric. Maps the logic.
                Examines language, nuance, and context.
              </p>
              <p className="max-w-[72ch] text-sm leading-6 text-muted-foreground">
                Your Gemini key is stored encrypted. The Worker decrypts it only for AI requests.
                Sessions sync to your account without end-to-end encryption.
              </p>
            </div>
          </AboutSection>

          <AboutSection
            icon={Layers}
            iconClassName="bg-accent"
            iconColorClassName="text-accent-foreground"
            title="TECH_STACK"
          >
            <StackBadges />
          </AboutSection>

          <AboutSection
            icon={Code}
            iconClassName="bg-success"
            iconColorClassName="text-success-foreground"
            title="OPEN_SOURCE"
          >
            <Button asChild variant="secondary">
              <a
                href="https://github.com/IvanMiao/LogosAI"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                View on GitHub
              </a>
            </Button>
          </AboutSection>

          <div className="flex items-center justify-between border-t-2 border-border pt-5 font-mono text-xs text-muted-foreground">
            <span>Active development</span>
            <span>© {new Date().getFullYear()} LogosAI</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
