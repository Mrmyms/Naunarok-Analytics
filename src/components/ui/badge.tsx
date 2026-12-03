import * as React from 'react';
import { cn } from '@/lib/cn';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'purple' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'blue';
}

const badgeVariants: Record<NonNullable<BadgeProps['variant']>, string> = {
  default: 'bg-[#1A1E2E] text-slate-300 border-[#23283D]',
  purple: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
  cyan: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  amber: 'bg-amber-400/15 text-amber-300 border-amber-400/35',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  blue: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
};

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold tracking-wide tabular whitespace-nowrap',
        badgeVariants[variant],
        className
      )}
      {...props}
    />
  );
}
