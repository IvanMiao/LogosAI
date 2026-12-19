import type { ComponentProps } from 'react';
import { cn } from '@/utils/class-name';
import { fieldStyles } from './field-styles';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(fieldStyles, 'block resize-y py-3 font-sans leading-7', className)} {...props} />;
}
