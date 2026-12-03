import * as React from 'react';
import { cn } from '@/lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-lg bg-[#1A1E2E]/80 border border-[#23283D]/50',
        className
      )}
    />
  );
}
