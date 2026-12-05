'use client';

import React, { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Swords, X } from 'lucide-react';
import RagnarokFieldHeatmap, { type FieldMarker } from '@/components/RagnarokFieldHeatmap';
import {
  getTeamAutoOpr,
  getTeamDisplayName,
  getTeamNpOpr,
  getTeamReliability,
  getTeamTeleOpr,
  type UnifiedMatchItem,
} from '@/lib/metrics';
import { detectRobotRole } from '@/lib/roles';
import type { TeamAnalytics } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export function DriveTeamModal({
  open,
  onClose,
  match,
  myTeam,
  teamMap,
  markers,
  partnerConflict,
}: {
  open: boolean;
  onClose: () => void;
  match: UnifiedMatchItem;
  myTeam: number;
  teamMap: Map<number, TeamAnalytics>;
  markers: FieldMarker[];
  partnerConflict: boolean;
}) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isRed = match.red.includes(myTeam);
  const myAlliance = isRed ? match.red : match.blue;
  const oppAlliance = isRed ? match.blue : match.red;

  const renderRobotStrip = (tid: number, side: 'red' | 'blue') => {
    const t = teamMap.get(tid);
    const role = t ? detectRobotRole(t) : null;
    const npOpr = getTeamNpOpr(t);
    const au = getTeamAutoOpr(t) ?? t?.autoAvg ?? null;
    const te = getTeamTeleOpr(t) ?? t?.teleAvg ?? null;
    const rel = getTeamReliability(t);
    const isMine = tid === myTeam;
    const latestNote = t?.notes?.[0];

    return (
      <div
        key={`${side}-${tid}`}
        className={cn(
          'rounded-xl border p-3.5 space-y-2',
          side === 'red'
            ? 'border-rose-500/40 bg-rose-500/10'
            : 'border-blue-500/40 bg-blue-500/10',
          isMine && 'ring-2 ring-purple-400/80'
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-xl font-black text-white tabular">#{tid}</span>
            {isMine && <Badge variant="purple">TÚ</Badge>}
            {role && (
              <span className="rounded bg-[#090A0F]/80 border border-[#23283D] px-2 py-0.5 text-[11px] font-bold text-slate-200">
                {role.role}
              </span>
            )}
          </div>
          <span className="rounded-md bg-[#090A0F]/80 border border-[#23283D] px-2 py-0.5 font-mono text-xs font-bold text-white tabular">
            Zona {t?.topStartPos || '—'}
          </span>
        </div>

        {getTeamDisplayName(t) && (
          <div className="truncate text-xs font-semibold text-slate-300">
            {getTeamDisplayName(t)}
          </div>
        )}

        <div className="grid grid-cols-4 gap-1.5 text-center tabular">
          <div className="rounded-lg bg-[#090A0F]/70 py-1.5">
            <div className="text-[10px] text-slate-400">npOPR</div>
            <div className="font-mono text-sm font-black text-white">
              {npOpr !== null ? npOpr.toFixed(1) : '—'}
            </div>
          </div>
          <div className="rounded-lg bg-[#090A0F]/70 py-1.5">
            <div className="text-[10px] text-slate-400">Auto</div>
            <div className="font-mono text-sm font-bold text-slate-200">
              {au !== null ? au.toFixed(0) : '—'}
            </div>
          </div>
          <div className="rounded-lg bg-[#090A0F]/70 py-1.5">
            <div className="text-[10px] text-slate-400">Tele</div>
            <div className="font-mono text-sm font-bold text-slate-200">
              {te !== null ? te.toFixed(0) : '—'}
            </div>
          </div>
          <div className="rounded-lg bg-[#090A0F]/70 py-1.5">
            <div className="text-[10px] text-slate-400">Rel%</div>
            <div
              className={cn(
                'font-mono text-sm font-bold',
                rel !== null && rel < 70 ? 'text-amber-300' : 'text-slate-200'
              )}
            >
              {rel !== null ? `${rel.toFixed(0)}%` : '—'}
            </div>
          </div>
        </div>

        {latestNote?.note && (
          <div className="rounded-lg bg-[#090A0F]/75 border border-[#23283D] px-2.5 py-1.5 text-xs text-slate-200 leading-snug">
            <span className="font-mono font-bold text-slate-400">Q{latestNote.match}:</span>{' '}
            {latestNote.note}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo Drive Team"
      className="fixed inset-0 z-50 bg-[#090A0F] overflow-y-auto overscroll-contain p-3 sm:p-6"
    >
      <div className="mx-auto max-w-5xl space-y-4">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#23283D] pb-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Swords className="h-5 w-5 text-purple-400" aria-hidden="true" />
            <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white tabular">
              Brief Drive Team · {match.isQual ? `Q${match.matchNum}` : `${match.level} #${match.matchNum}`}
            </h2>
            {partnerConflict ? (
              <Badge variant="amber">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Choque Auto
              </Badge>
            ) : (
              <Badge variant="emerald">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Auto Libre
              </Badge>
            )}
          </div>

          <Button ref={closeBtnRef} variant="secondary" size="md" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" /> Cerrar
          </Button>
        </div>

        {/* Scoreboard Bar */}
        <div className="grid grid-cols-3 items-center gap-3 rounded-xl border border-[#23283D] bg-[#0E1018] p-3 text-center tabular">
          <div>
            <div className="text-[11px] font-bold uppercase text-rose-300">
              Rojo {isRed ? '(TÚ)' : ''}
            </div>
            <div className="font-mono text-3xl font-black text-white">
              {match.played ? match.redScore ?? '—' : match.redEst?.toFixed(0) ?? '—'}
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-mono font-bold text-slate-300">
              {match.redWinPct !== null && match.blueWinPct !== null
                ? `${match.redWinPct.toFixed(0)}% / ${match.blueWinPct.toFixed(0)}%`
                : 'Proyección'}
            </div>
            {match.redWinPct !== null && match.blueWinPct !== null && (
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#131622]">
                <div className="bg-rose-500" style={{ width: `${match.redWinPct}%` }} />
                <div className="bg-blue-500" style={{ width: `${match.blueWinPct}%` }} />
              </div>
            )}
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase text-blue-300">
              Azul {!isRed ? '(TÚ)' : ''}
            </div>
            <div className="font-mono text-3xl font-black text-white">
              {match.played ? match.blueScore ?? '—' : match.blueEst?.toFixed(0) ?? '—'}
            </div>
          </div>
        </div>

        {/* Alliances + Field Map */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Nuestra Alianza
            </div>
            {myAlliance.map((tid) => renderRobotStrip(tid, isRed ? 'red' : 'blue'))}
          </div>

          <div className="lg:col-span-4 rounded-xl border border-[#23283D] bg-[#0E1018] p-3">
            <div className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-slate-300">
              Zonas Auto en Cancha
            </div>
            <RagnarokFieldHeatmap markers={markers} />
          </div>

          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Alianza Rival
            </div>
            {oppAlliance.map((tid) => renderRobotStrip(tid, isRed ? 'blue' : 'red'))}
          </div>
        </div>
      </div>
    </div>
  );
}
