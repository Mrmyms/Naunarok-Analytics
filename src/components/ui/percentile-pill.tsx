import * as React from 'react';
import { cn } from '@/lib/cn';

export function PercentilePill({
  percentile,
  compact = false,
  className,
}: {
  percentile: number | null | undefined;
  compact?: boolean;
  className?: string;
}) {
  if (percentile === null || percentile === undefined || !Number.isFinite(percentile)) {
    return null;
  }

  const p = Math.max(0, Math.min(100, Math.round(percentile)));
  const topPct = Math.max(1, 100 - p);

  let tone = 'bg-slate-500/15 text-slate-300 border-slate-500/30';
  let label = compact ? `P${p}` : `Top ${topPct}%`;

  if (p >= 95) {
    tone = 'bg-amber-400/18 text-amber-300 border-amber-400/40';
    label = compact ? `Top 5%` : `Top 5%`;
  } else if (p >= 90) {
    tone = 'bg-purple-500/20 text-purple-300 border-purple-500/40';
    label = `Top 10%`;
  } else if (p >= 75) {
    tone = 'bg-sky-500/15 text-sky-300 border-sky-500/35';
    label = `Top 25%`;
  } else if (p >= 50) {
    tone = 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30';
    label = `P${p}`;
  } else {
    label = `P${p}`;
  }

  return (
    <span
      title={`Percentil ${p} en el evento`}
      className={cn(
        'inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold tabular leading-none whitespace-nowrap',
        tone,
        className
      )}
    >
      {label}
    </span>
  );
}
