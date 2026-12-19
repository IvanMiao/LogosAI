import type { ComponentProps } from 'react';
import { cn } from '@/utils/class-name';
import { fieldStyles } from './field-styles';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(fieldStyles, 'h-11', className)} {...props} />;
}
