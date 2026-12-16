import type { ComponentProps } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/utils/class-name';
import { Input } from './input';

interface SearchFieldProps extends Omit<ComponentProps<'input'>, 'type' | 'className'> {
  label: string;
  wrapperClassName?: string;
}

export function SearchField({ label, wrapperClassName, ...props }: SearchFieldProps) {
  return (
    <label className={cn('relative block', wrapperClassName)}>
      <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <span className="sr-only">{label}</span>
      <Input {...props} type="search" className="ps-9 pe-3 sm:text-sm" />
    </label>
  );
}
