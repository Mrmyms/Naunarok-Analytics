'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Activity,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  Database,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import { buildUnifiedMatches } from '@/lib/metrics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export function OpsHealthDrawer() {
  const {
    eventCode,
    season,
    payload,
    loading,
    isRevalidating,
    isOffline,
    pendingSyncCount,
    refreshAnalytics,
    flushPicklistQueue,
    timestoneRefreshing,
    triggerTimestoneRefresh,
    opsDrawerOpen,
    setOpsDrawerOpen,
    openQuickPeek,
  } = useBeyonder();

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (opsDrawerOpen) {
      prevFocusRef.current = document.activeElement as HTMLElement | null;
      requestAnimationFrame(() => closeBtnRef.current?.focus());
    } else if (prevFocusRef.current) {
      prevFocusRef.current.focus?.();
      prevFocusRef.current = null;
    }
  }, [opsDrawerOpen]);

  useEffect(() => {
    if (!opsDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpsDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [opsDrawerOpen, setOpsDrawerOpen]);

  const pitStats = useMemo(() => {
    const teams = payload?.teams || [];
    const withPit = teams.filter((t) => Boolean(t.pit)).length;
    const withPhotos = teams.filter((t) => (t.pit?.photos?.length ?? 0) > 0).length;
    const missingPit = teams.filter((t) => !t.pit).slice(0, 12);
    return { total: teams.length, withPit, withPhotos, missingPit };
  }, [payload?.teams]);

  const scoutingCoverage = useMemo(() => {
    const unified = buildUnifiedMatches(payload);
    const playedQuals = unified.filter((m) => m.isQual && m.played);
    const scoutByMatch = new Map<number, Set<number>>();
    for (const r of payload?.matches || []) {
      const s = scoutByMatch.get(r.match) || new Set<number>();
      s.add(r.team);
      scoutByMatch.set(r.match, s);
    }

    let completeCount = 0;
    const incompleteMatches: Array<{ matchNum: number; count: number }> = [];
    for (const m of playedQuals) {
      const c = scoutByMatch.get(m.matchNum)?.size ?? 0;
      if (c >= 4) completeCount += 1;
      else incompleteMatches.push({ matchNum: m.matchNum, count: c });
    }

    return {
      totalPlayed: playedQuals.length,
      completeCount,
      incompleteMatches: incompleteMatches.slice(0, 8),
    };
  }, [payload]);

  if (!opsDrawerOpen) return null;

  const ts = payload?.timestone;
  const seasonSuffix = season !== 2026 ? `?season=${season}` : '';
  const pitPct = pitStats.total > 0 ? Math.round((pitStats.withPit / pitStats.total) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Estado de datos y operaciones"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]"
      onClick={() => setOpsDrawerOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'fixed bg-[#0E1018] border-[#343B59] shadow-2xl shadow-black/90 flex flex-col overflow-hidden',
          'inset-x-0 bottom-0 max-h-[88dvh] rounded-t-2xl border-t sheet-enter-up',
          'sm:inset-y-0 sm:right-0 sm:left-auto sm:w-full sm:max-w-md sm:max-h-none sm:rounded-none sm:border-t-0 sm:border-l sm:drawer-enter-right'
        )}
      >
        <div className="sm:hidden flex justify-center pt-2 pb-1">
          <span className="h-1 w-10 rounded-full bg-[#343B59]" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#23283D] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-purple-400" aria-hidden="true" />
            <h2 className="text-sm font-black tracking-tight text-white">
              Operaciones &amp; Datos · {eventCode}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => setOpsDrawerOpen(false)}
            aria-label="Cerrar panel de operaciones"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1A1E2E] hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
          {/* 1. Sources & Sync */}
          <section className="rounded-xl border border-[#23283D] bg-[#131622] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Database className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                Fuentes en vivo
              </span>
              {payload?.updatedAt && (
                <span className="font-mono text-[11px] text-slate-400 tabular">
                  {payload.updatedAt}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs tabular">
              <div className="rounded-lg border border-[#23283D] bg-[#090A0F]/60 p-2">
                <div className="text-[10px] font-bold uppercase text-slate-400">Neon</div>
                <div className="mt-0.5 font-mono font-bold text-white">
                  {payload?.matchesCount ?? 0} reg
                </div>
              </div>
              <div className="rounded-lg border border-[#23283D] bg-[#090A0F]/60 p-2">
                <div className="text-[10px] font-bold uppercase text-slate-400">FTCScout</div>
                <div className="mt-0.5 font-mono font-bold text-slate-200">
                  {payload?.ftcScout?.available
                    ? `${payload.ftcScout.matchesCount} M`
                    : 'Sin datos'}
                </div>
              </div>
              <div className="rounded-lg border border-[#23283D] bg-[#090A0F]/60 p-2">
                <div className="text-[10px] font-bold uppercase text-slate-400">TOA</div>
                <div className="mt-0.5 font-mono font-bold text-slate-200">
                  {payload?.toa?.available
                    ? `${payload.toa.playedQuals}/${payload.toa.totalQuals} Q`
                    : 'Sin datos'}
                </div>
              </div>
            </div>

            {(isOffline || pendingSyncCount > 0) && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
                  {isOffline ? (
                    <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isOffline
                    ? `Modo offline · ${pendingSyncCount} pendientes`
                    : `${pendingSyncCount} cambios de Picklist por subir`}
                </span>
                {!isOffline && pendingSyncCount > 0 && (
                  <Button variant="secondary" size="sm" onClick={() => flushPicklistQueue()}>
                    Sincronizar
                  </Button>
                )}
              </div>
            )}

            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              disabled={loading || isRevalidating}
              onClick={() => refreshAnalytics(true)}
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', (loading || isRevalidating) && 'animate-spin')}
                aria-hidden="true"
              />
              {loading || isRevalidating ? 'Actualizando…' : 'Refrescar datos ahora'}
            </Button>
          </section>

          {/* 2. Timestone Monte Carlo */}
          <section className="rounded-xl border border-[#23283D] bg-[#131622] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">Simulador Timestone</span>
              {ts?.available ? (
                <Badge variant={ts.isStale ? 'amber' : 'emerald'}>
                  {ts.ageMinutes !== null ? `Hace ${ts.ageMinutes}m` : 'Disponible'}
                </Badge>
              ) : (
                <Badge>Sin ejecutar</Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Proyecta probabilidades de victoria por match y standings Top 4 con simulación Monte Carlo.
            </p>
            <Button
              variant="primary"
              size="sm"
              className="w-full"
              disabled={timestoneRefreshing}
              onClick={() => triggerTimestoneRefresh(false)}
            >
              <Activity
                className={cn('h-3.5 w-3.5', timestoneRefreshing && 'animate-pulse')}
                aria-hidden="true"
              />
              {timestoneRefreshing ? 'Ejecutando Timestone…' : 'Recalcular Timestone'}
            </Button>
          </section>

          {/* 3. Pit Scouting Coverage */}
          <section className="rounded-xl border border-[#23283D] bg-[#131622] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs tabular">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                <Camera className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />
                Cobertura Pit Scouting
              </span>
              <span className="font-mono text-slate-300">
                {pitStats.withPit}/{pitStats.total} ({pitPct}%) · {pitStats.withPhotos} fotos
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#090A0F]">
              <div
                className="h-full rounded-full bg-purple-500 transition-[width] duration-300"
                style={{ width: `${pitPct}%` }}
              />
            </div>

            {pitStats.missingPit.length === 0 ? (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Todos los equipos tienen ficha de Pit.
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-[11px] text-slate-400">
                  Pendientes de Pit ({pitStats.total - pitStats.withPit}):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pitStats.missingPit.map((t) => (
                    <button
                      key={t.team}
                      type="button"
                      onClick={() => openQuickPeek(t.team)}
                      className="rounded-md border border-[#23283D] bg-[#090A0F]/70 px-2 py-1 font-mono text-[11px] font-bold text-slate-200 hover:border-purple-400 hover:text-white cursor-pointer"
                    >
                      #{t.team}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 4. Track Scouting Coverage */}
          <section className="rounded-xl border border-[#23283D] bg-[#131622] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs tabular">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Scouting en Pista (Quals)
              </span>
              <span className="font-mono text-slate-300">
                {scoutingCoverage.completeCount}/{scoutingCoverage.totalPlayed} completos (4/4)
              </span>
            </div>

            {scoutingCoverage.incompleteMatches.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-slate-400">
                  Partidos jugados con &lt; 4 robots capturados:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {scoutingCoverage.incompleteMatches.map((m) => (
                    <Link
                      key={m.matchNum}
                      href={`/e/${eventCode}/match/${m.matchNum}${seasonSuffix}`}
                      onClick={() => setOpsDrawerOpen(false)}
                      className="rounded-md border border-[#23283D] bg-[#090A0F]/70 px-2 py-1 font-mono text-[11px] font-bold text-slate-200 hover:border-purple-400 hover:text-white"
                    >
                      Q{m.matchNum}{' '}
                      <span className="text-slate-400 font-normal">({m.count}/4)</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
