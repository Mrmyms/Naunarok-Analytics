'use client';

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Calendar,
  GitCompare,
  ListChecks,
  RefreshCw,
  Search,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import { buildUnifiedMatches, getTeamDisplayName, getTeamNpOpr } from '@/lib/metrics';
import { cn } from '@/lib/cn';

export function CommandPalette() {
  const router = useRouter();
  const {
    eventCode,
    season,
    payload,
    commandOpen,
    setCommandOpen,
    classificationByTeam,
    setEventPickerOpen,
    setOpsDrawerOpen,
    triggerTimestoneRefresh,
  } = useBeyonder();

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (commandOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setQuery('');
      setActiveIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus?.();
      previousFocusRef.current = null;
    }
  }, [commandOpen]);

  const matches = useMemo(() => buildUnifiedMatches(payload), [payload]);

  const items = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const seasonSuffix = season !== 2026 ? `?season=${season}` : '';
    const seasonAmp = season !== 2026 ? `&season=${season}` : '';
    const out: Array<{
      id: string;
      group: string;
      title: string;
      subtitle: string;
      badge?: string;
      icon: React.ReactNode;
      run: () => void;
    }> = [];

    // Check "4010 vs 12345" compare syntax
    const vsMatch = q.match(/^(\d{2,6})\s*(?:vs|v|-|\/)\s*(\d{2,6})$/i);
    if (vsMatch) {
      const t1 = Number(vsMatch[1]);
      const t2 = Number(vsMatch[2]);
      out.push({
        id: `cmp-${t1}-${t2}`,
        group: 'Comparar 1v1',
        title: `Comparar #${t1} vs #${t2}`,
        subtitle: 'Abrir perfil lado a lado con radar y desglose BIOBUZZ',
        icon: <GitCompare className="h-4 w-4 text-purple-400" />,
        run: () => router.push(`/e/${eventCode}/team/${t1}?compare=${t2}${seasonAmp}`),
      });
    }

    // Search teams
    const teams = payload?.teams || [];
    const matchedTeams = teams
      .filter((t) => {
        if (!q) return true;
        const name = getTeamDisplayName(t).toLowerCase();
        return String(t.team).includes(q) || name.includes(q);
      })
      .slice(0, q ? 8 : 5);

    for (const t of matchedTeams) {
      const cls = classificationByTeam.get(t.team);
      const opr = getTeamNpOpr(t);
      const name = getTeamDisplayName(t);
      out.push({
        id: `team-${t.team}`,
        group: 'Equipos',
        title: `#${t.team}${name ? ` — ${name}` : ''}`,
        subtitle: `Rank #${t.rank} · EPA ${t.epaNetAvg.toFixed(1)}${opr !== null ? ` · npOPR ${opr.toFixed(1)}` : ''}`,
        badge: cls ? `Tier ${cls.tier}` : undefined,
        icon: <Trophy className="h-4 w-4 text-sky-400" />,
        run: () => router.push(`/e/${eventCode}/team/${t.team}${seasonSuffix}`),
      });
    }

    // Search matches (e.g. "q14", "14", "match 14")
    const matchDigits = q.replace(/^(?:q|qual|match|m)\s*/i, '');
    if (matchDigits && /^\d+$/.test(matchDigits)) {
      const mNum = Number(matchDigits);
      const found = matches.filter((m) => m.matchNum === mNum);
      if (found.length > 0) {
        for (const fm of found) {
          out.push({
            id: `match-${fm.key}`,
            group: 'Matches',
            title: `${fm.isQual ? 'Qual' : fm.level} #${fm.matchNum}`,
            subtitle: `Rojo (${fm.red.join(' · ')}) vs Azul (${fm.blue.join(' · ')})`,
            badge: fm.played ? `${fm.redScore ?? 0}-${fm.blueScore ?? 0}` : 'Próximo',
            icon: <Swords className="h-4 w-4 text-rose-400" />,
            run: () => router.push(`/e/${eventCode}/match/${fm.matchNum}${seasonSuffix}`),
          });
        }
      } else {
        out.push({
          id: `match-go-${mNum}`,
          group: 'Matches',
          title: `Ir a Match #${mNum}`,
          subtitle: 'Abrir breakdown de partido',
          icon: <Swords className="h-4 w-4 text-rose-400" />,
          run: () => router.push(`/e/${eventCode}/match/${mNum}${seasonSuffix}`),
        });
      }
    }

    // Navigation & actions
    const actions = [
      {
        id: 'nav-cmd',
        group: 'Navegación',
        title: 'Match',
        subtitle: 'Resumen de equipo y próximo partido',
        icon: <Swords className="h-4 w-4 text-purple-400" />,
        run: () => router.push(`/e/${eventCode}${seasonSuffix}`),
      },
      {
        id: 'nav-rank',
        group: 'Navegación',
        title: 'Equipos',
        subtitle: 'Rankings OPR y standings',
        icon: <Trophy className="h-4 w-4 text-amber-300" />,
        run: () => router.push(`/e/${eventCode}/rankings${seasonSuffix}`),
      },
      {
        id: 'nav-matches',
        group: 'Navegación',
        title: 'Horario',
        subtitle: 'Matches y win%',
        icon: <Calendar className="h-4 w-4 text-sky-400" />,
        run: () => router.push(`/e/${eventCode}/matches${seasonSuffix}`),
      },
      {
        id: 'nav-pick',
        group: 'Navegación',
        title: 'Alianzas',
        subtitle: 'Picklist y orden de selección',
        icon: <ListChecks className="h-4 w-4 text-emerald-400" />,
        run: () => router.push(`/e/${eventCode}/picklist${seasonSuffix}`),
      },
      {
        id: 'nav-sim',
        group: 'Navegación',
        title: 'Simulador 2v2',
        subtitle: 'Match Perfecto y simulación 2v2',
        icon: <Sparkles className="h-4 w-4 text-purple-400" />,
        run: () => router.push(`/e/${eventCode}/simulator${seasonSuffix}`),
      },
      {
        id: 'act-ops',
        group: 'Acciones',
        title: 'Operaciones & Cobertura (Ops)',
        subtitle: 'Estado de fuentes, Pits faltantes y Timestone',
        icon: <Activity className="h-4 w-4 text-emerald-400" />,
        run: () => setOpsDrawerOpen(true),
      },
      {
        id: 'act-ev',
        group: 'Acciones',
        title: 'Cambiar evento',
        subtitle: 'Explorar torneos FTC',
        icon: <Search className="h-4 w-4 text-slate-300" />,
        run: () => setEventPickerOpen(true),
      },
      {
        id: 'act-ts',
        group: 'Acciones',
        title: 'Recalcular Timestone',
        subtitle: 'Recalcular Monte Carlo',
        icon: <RefreshCw className="h-4 w-4 text-sky-300" />,
        run: () => triggerTimestoneRefresh(false),
      },
    ];

    for (const act of actions) {
      if (
        !q ||
        act.title.toLowerCase().includes(q) ||
        act.subtitle.toLowerCase().includes(q)
      ) {
        out.push(act);
      }
    }

    return out;
  }, [
    classificationByTeam,
    eventCode,
    matches,
    payload?.teams,
    deferredQuery,
    router,
    season,
    setEventPickerOpen,
    setOpsDrawerOpen,
    triggerTimestoneRefresh,
  ]);

  if (!commandOpen) return null;

  const execute = (item: (typeof items)[number]) => {
    setCommandOpen(false);
    item.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setCommandOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      execute(items[activeIdx]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Búsqueda rápida de equipos y matches"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 backdrop-blur-sm px-4 pt-16 sm:pt-24"
      onClick={() => setCommandOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#343B59] bg-[#0E1018] shadow-2xl shadow-black/80"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#23283D] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-purple-400" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            aria-label="Buscar equipo, match o comparativa"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="#4010, Q14 o 4010 vs 19746…"
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(false)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-[#1A1E2E] hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            aria-label="Cerrar buscador"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto overscroll-contain p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Sin resultados para &ldquo;{query}&rdquo;.
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => execute(item)}
                onMouseEnter={() => setActiveIdx(idx)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer',
                  idx === activeIdx
                    ? 'bg-[#1A1E2E] text-white'
                    : 'text-slate-300 hover:bg-[#131622]'
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#23283D] bg-[#131622]">
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{item.title}</div>
                    <div className="truncate text-[11px] text-slate-400">{item.subtitle}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {item.badge && (
                    <span className="rounded-md border border-purple-500/30 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold text-purple-200 tabular">
                      {item.badge}
                    </span>
                  )}
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                </div>
              </button>
            ))
          )}
        </div>

        <div className="hidden sm:flex items-center justify-end border-t border-[#23283D] bg-[#090A0F]/80 px-4 py-2 text-[11px] text-slate-500">
          <span>↑↓ · Enter · Esc</span>
        </div>
      </div>
    </div>
  );
}
