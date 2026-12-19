import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Brain, Info, LogOut, Menu, Settings } from 'lucide-react';
import { useAuth } from '@/features/auth';

export function Header() {
  const navigate = useNavigate();
  const auth = useAuth();

  const signOut = async () => {
    await auth.signOut();
    navigate('/');
  };

  return (
    <header className="mb-6 sm:mb-8">
      <Card className="p-3 sm:p-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/app')}
            className="group flex min-w-0 items-center gap-2 border-0 bg-transparent p-0 text-left transition-opacity hover:opacity-80 sm:gap-4"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-border bg-primary shadow-hard-sm sm:h-12 sm:w-12">
              <Brain className="h-6 w-6 text-primary-foreground sm:h-7 sm:w-7" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block truncate font-brand text-xl font-bold tracking-tight text-foreground sm:text-3xl">
                LogosAI
              </span>
              <p className="mt-0.5 hidden font-mono text-sm text-muted-foreground sm:block">
                DEEP_TEXT_ANALYSIS
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="secondary" size="icon" aria-label="Open menu" className="size-9 shadow-hard-sm">
                  <Menu aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel className="truncate">
                  {auth.user?.name || auth.user?.email}
                  <span className="mt-0.5 block truncate font-normal">{auth.user?.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-border" />
                <DropdownMenuItem
                  onClick={() => navigate('/app/settings')}
                  className="gap-2 focus:bg-primary focus:text-primary-foreground rounded-none"
                >
                  <Settings className="w-4 h-4" />
                  <span>Settings</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-border" />
                <DropdownMenuItem
                  onClick={() => navigate('/app/about')}
                  className="gap-2 rounded-none focus:bg-primary focus:text-primary-foreground"
                >
                  <Info className="h-4 w-4" />
                  <span>About</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-border" />
                <DropdownMenuItem
                  onClick={() => void signOut()}
                  className="gap-2 rounded-none text-error-foreground focus:bg-destructive"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </Card>
    </header>
  );
}
