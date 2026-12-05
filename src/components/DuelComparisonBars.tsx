'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface DuelMetric {
  label: string;
  leftVal: number;
  rightVal: number;
  lowerIsBetter?: boolean;
  unit?: string;
}

export default function DuelComparisonBars({
  leftTitle,
  rightTitle,
  leftColor = '#E11D48',
  rightColor = '#38BDF8',
  metrics,
}: {
  leftTitle: string;
  rightTitle: string;
  leftColor?: string;
  rightColor?: string;
  metrics: DuelMetric[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Comparativa Directa por Categoría</CardTitle>
        <div className="flex items-center gap-3.5 text-[11px] font-extrabold tabular">
          <span style={{ color: leftColor }}>■ {leftTitle}</span>
          <span style={{ color: rightColor }}>■ {rightTitle}</span>
        </div>
      </CardHeader>

      <CardContent className="space-y-2.5">
        {metrics.map((m) => {
          let leftPct = 50;
          if (m.leftVal === m.rightVal) {
            leftPct = 50;
          } else if (m.leftVal < 0 || m.rightVal < 0) {
            const minVal = Math.min(m.leftVal, m.rightVal);
            const pad = Math.max(1, Math.abs(m.leftVal - m.rightVal) * 0.25);
            const adjL = m.leftVal - minVal + pad;
            const adjR = m.rightVal - minVal + pad;
            leftPct = Math.max(5, Math.min(95, (adjL / (adjL + adjR)) * 100));
          } else {
            const sum = m.leftVal + m.rightVal;
            leftPct = Math.max(0, Math.min(100, sum > 0 ? (m.leftVal / sum) * 100 : 50));
          }
          const leftWins = m.lowerIsBetter ? m.leftVal < m.rightVal : m.leftVal > m.rightVal;
          const rightWins = m.lowerIsBetter ? m.rightVal < m.leftVal : m.rightVal > m.leftVal;

          return (
            <div key={m.label} className="space-y-1">
              <div className="grid grid-cols-[80px_1fr_80px] items-center text-xs tabular">
                <span
                  className={leftWins ? 'font-black' : 'font-bold text-slate-300'}
                  style={leftWins ? { color: leftColor } : undefined}
                >
                  {m.leftVal.toFixed(1)}
                  {m.unit || ''}
                </span>
                <span className="text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {m.label}
                </span>
                <span
                  className={rightWins ? 'text-right font-black' : 'text-right font-bold text-slate-300'}
                  style={rightWins ? { color: rightColor } : undefined}
                >
                  {m.rightVal.toFixed(1)}
                  {m.unit || ''}
                </span>
              </div>

              <div className="flex h-2 w-full overflow-hidden rounded-full border border-[#23283D] bg-[#090A0F]">
                <div
                  className="h-full transition-[width] duration-200"
                  style={{ width: `${leftPct}%`, background: leftColor }}
                />
                <div
                  className="h-full transition-[width] duration-200"
                  style={{ width: `${100 - leftPct}%`, background: rightColor }}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
