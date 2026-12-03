'use client';

import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Camera, Search } from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import {
  getTeamAutoOpr,
  getTeamDisplayName,
  getTeamEpa,
  getTeamNpOpr,
  getTeamRecord,
  getTeamReliability,
  getTeamTeleOpr,
} from '@/lib/metrics';
import {
  detectRobotRole,
  PICK_TAG_META,
  SCORING_PROFILES,
  type PickTag,
  type RobotRole,
  type ScoringProfileId,
} from '@/lib/roles';
import type { TeamAnalytics } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PercentilePill } from '@/components/ui/percentile-pill';
import { SegmentedTabs } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

type SubTab = 'rankings' | 'standings' | 'audit';
type PresetId = 'ftsee' | 'biobuzz' | 'toa';
type SortKey =
  | 'rank'
  | 'team'
  | 'classScore'
  | 'epa'
  | 'npOpr'
  | 'auOpr'
  | 'teOpr'
  | 'bdpr'
  | 'bccwm'
  | 'floor'
  | 'luck'
  | 'reliability'
  | 'fouls'
  | 'auto'
  | 'tele'
  | 'balancin'
  | 'flor';

function SortHeader({
  label,
  k,
  sortKey,
  sortAsc,
  onSort,
  align = 'right',
  title,
}: {
  label: string;
  k: SortKey;
  sortKey: SortKey;
  sortAsc: boolean;
  onSort: (k: SortKey) => void;
  align?: 'left' | 'right';
  title?: string;
}) {
  const active = sortKey === k;
  return (
    <th
      title={title}
      aria-sort={active ? (sortAsc ? 'ascending' : 'descending') : 'none'}
      className={cn(
        'whitespace-nowrap px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider',
        align === 'right' ? 'text-right' : 'text-left',
        active ? 'text-purple-300' : 'text-slate-400'
      )}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className="inline-flex items-center gap-1 cursor-pointer hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
      >
        <span>{label}</span>
        {active ? (
          sortAsc ? (
            <ArrowUp className="h-3 w-3 text-purple-400" />
          ) : (
            <ArrowDown className="h-3 w-3 text-purple-400" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-35" />
        )}
      </button>
    </th>
  );
}

export default function RankingsPage() {
  const searchParams = useSearchParams();
  const {
    eventCode,
    payload,
    loading,
    myTeam,
    scoringProfile,
    setScoringProfile,
    classificationByTeam,
    picklistMap,
    cyclePickTag,
  } = useBeyonder();

  const [subTab, setSubTab] = useState<SubTab>('rankings');
  const [preset, setPreset] = useState<PresetId>('ftsee');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [roleFilter, setRoleFilter] = useState<'ALL' | RobotRole>('ALL');
  const [onlyReliable, setOnlyReliable] = useState(false);
  const [onlyLowFouls, setOnlyLowFouls] = useState(false);
  const [onlyWithPit, setOnlyWithPit] = useState(false);
  const [hideDrafted, setHideDrafted] = useState(false);
  const [prioritizePicklist, setPrioritizePicklist] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('npOpr');
  const [sortAsc, setSortAsc] = useState(false);

  useEffect(() => {
    const sub = searchParams.get('sub');
    if (sub === 'standings' || sub === 'audit' || sub === 'rankings') {
      setSubTab(sub);
    }
  }, [searchParams]);

  const teams = useMemo(() => payload?.teams || [], [payload]);

  const getMetric = (t: TeamAnalytics, key: SortKey): number | null => {
    switch (key) {
      case 'rank':
        return t.ftcScout?.rank ?? t.toa?.rank ?? t.rank;
      case 'team':
        return t.team;
      case 'classScore':
        return classificationByTeam.get(t.team)?.score ?? 0;
      case 'epa':
        return getTeamEpa(t);
      case 'npOpr':
        return getTeamNpOpr(t);
      case 'auOpr':
        return getTeamAutoOpr(t);
      case 'teOpr':
        return getTeamTeleOpr(t);
      case 'bdpr':
        return t.bopr?.bdpr ?? t.timestone?.dpr ?? null;
      case 'bccwm':
        return t.bopr?.bccwm ?? t.timestone?.ccwm ?? null;
      case 'floor':
        return t.consistency?.floor ?? null;
      case 'luck':
        return t.scheduleLuck?.luckDelta ?? null;
      case 'reliability':
        return getTeamReliability(t);
      case 'fouls':
        return t.matchesPlayed > 0 ? t.foulsAvg : null;
      case 'auto':
        return t.matchesPlayed > 0 ? t.autoAvg : getTeamAutoOpr(t);
      case 'tele':
        return t.matchesPlayed > 0 ? t.teleAvg : getTeamTeleOpr(t);
      case 'balancin':
        return t.balancinAutoAvg + t.balancinTeleAvg;
      case 'flor':
        return t.florAvg;
    }
  };

  const filteredTeams = useMemo(() => {
    const tagPriority: Record<PickTag, number> = { top: 0, pick: 1, none: 2, avoid: 3, drafted: 4 };
    const q = deferredSearch.trim().toLowerCase();

    return teams
      .filter((t) => {
        if (q) {
          const name = getTeamDisplayName(t).toLowerCase();
          if (!String(t.team).includes(q) && !name.includes(q)) return false;
        }
        if (roleFilter !== 'ALL' && detectRobotRole(t).role !== roleFilter) return false;
        if (onlyReliable && (getTeamReliability(t) ?? 0) < 70) return false;
        if (onlyLowFouls && t.matchesPlayed > 0 && t.foulsAvg > 15) return false;
        if (onlyWithPit && !t.pit) return false;
        const tag = (picklistMap.get(t.team)?.tag || 'none') as PickTag;
        if (hideDrafted && tag === 'drafted') return false;
        return true;
      })
      .sort((a, b) => {
        if (prioritizePicklist) {
          const pa = tagPriority[(picklistMap.get(a.team)?.tag || 'none') as PickTag];
          const pb = tagPriority[(picklistMap.get(b.team)?.tag || 'none') as PickTag];
          if (pa !== pb) return pa - pb;
        }
        const av = getMetric(a, sortKey);
        const bv = getMetric(b, sortKey);
        if (av === null && bv === null) return a.rank - b.rank;
        if (av === null) return 1;
        if (bv === null) return -1;
        const diff = av - bv;
        return sortAsc ? diff : -diff;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    teams,
    deferredSearch,
    roleFilter,
    onlyReliable,
    onlyLowFouls,
    onlyWithPit,
    hideDrafted,
    prioritizePicklist,
    picklistMap,
    sortKey,
    sortAsc,
    classificationByTeam,
  ]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'rank' || key === 'team' || key === 'bdpr' || key === 'fouls');
    }
  };

  const base = `/e/${eventCode}`;
  const hasActiveFilters =
    search.trim() !== '' ||
    roleFilter !== 'ALL' ||
    onlyReliable ||
    onlyLowFouls ||
    onlyWithPit ||
    hideDrafted ||
    prioritizePicklist;

  const clearFilters = () => {
    setSearch('');
    setRoleFilter('ALL');
    setOnlyReliable(false);
    setOnlyLowFouls(false);
    setOnlyWithPit(false);
    setHideDrafted(false);
    setPrioritizePicklist(false);
  };

  if (loading && !payload) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Header & Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
          Rankings · {eventCode}
        </h1>

        <SegmentedTabs
          value={subTab}
          onChange={setSubTab}
          options={[
            { id: 'rankings', label: 'Rankings', badge: filteredTeams.length },
            {
              id: 'standings',
              label: 'Standings',
              badge: payload?.timestone?.standings?.length || 0,
            },
            {
              id: 'audit',
              label: 'TOA',
              badge: payload?.toa?.flaggedAuditsCount || 0,
            },
          ]}
        />
      </div>

      {subTab === 'rankings' && (
        <>
          {/* Filter & Preset Bar */}
          <Card className="p-2.5 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  enterKeyHint="search"
                  aria-label="Filtrar equipos por número o nombre"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar # o nombre…"
                  className="h-9 w-full rounded-lg border border-[#23283D] bg-[#131622] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-purple-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                />
              </div>

              <select
                aria-label="Perfil de pesos de clasificación"
                value={scoringProfile}
                onChange={(e) => setScoringProfile(e.target.value as ScoringProfileId)}
                className="h-9 rounded-lg border border-[#23283D] bg-[#131622] px-2.5 text-xs font-semibold text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                title="Perfil de pesos para Tier S/A/B/C"
              >
                {Object.values(SCORING_PROFILES).map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#131622] text-slate-200">
                    Perfil: {p.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por rol del robot"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | RobotRole)}
                className="h-9 rounded-lg border border-[#23283D] bg-[#131622] px-2.5 text-xs font-semibold text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                <option value="ALL" className="bg-[#131622] text-slate-200">Rol: Todos</option>
                <option value="BALANCÍN" className="bg-[#131622] text-slate-200">Balancín</option>
                <option value="FLOR" className="bg-[#131622] text-slate-200">Flor</option>
                <option value="HÍBRIDO" className="bg-[#131622] text-slate-200">Híbrido</option>
                <option value="GARDEN" className="bg-[#131622] text-slate-200">Garden</option>
                <option value="BASE" className="bg-[#131622] text-slate-200">Base</option>
              </select>

              <SegmentedTabs
                value={preset}
                onChange={setPreset}
                options={[
                  { id: 'ftsee', label: 'FTSee Pro' },
                  { id: 'biobuzz', label: 'BIOBUZZ' },
                  { id: 'toa', label: 'Cruce TOA' },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { label: 'Confiable ≥70%', active: onlyReliable, toggle: () => setOnlyReliable((v) => !v) },
                    { label: 'Bajas faltas', active: onlyLowFouls, toggle: () => setOnlyLowFouls((v) => !v) },
                    { label: 'Con Pit', active: onlyWithPit, toggle: () => setOnlyWithPit((v) => !v) },
                    { label: 'Ocultar Drafted', active: hideDrafted, toggle: () => setHideDrafted((v) => !v) },
                    { label: 'Priorizar Picklist', active: prioritizePicklist, toggle: () => setPrioritizePicklist((v) => !v) },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={chip.toggle}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                      chip.active
                        ? 'border-purple-500/50 bg-purple-500/20 text-purple-200'
                        : 'border-[#23283D] bg-[#131622] text-slate-400 hover:text-slate-200'
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400 tabular">
                <span>
                  {filteredTeams.length}/{teams.length}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-md border border-[#23283D] bg-[#131622] px-2 py-0.5 text-[11px] font-semibold text-slate-200 hover:border-[#343B59] hover:text-white cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>
          </Card>

          {/* Desktop High-Density Table */}
          <Card className="hidden md:block overflow-hidden">
            <div className="max-h-[72vh] overflow-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-20 border-b border-[#23283D] bg-[#090A0F]/95 backdrop-blur-sm">
                  <tr>
                    <SortHeader label="Rk" k="rank" align="left" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                    <SortHeader label="Equipo" k="team" align="left" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                    <th className="px-2 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Pick
                    </th>
                    <SortHeader label="Tier" k="classScore" align="left" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />

                    {preset === 'ftsee' && (
                      <>
                        <SortHeader label="npOPR" k="npOpr" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} title="Non-Penalty OPR (Anti-Bias / FTCScout / TOA)" />
                        <SortHeader label="auOPR" k="auOpr" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} title="Autonomous OPR" />
                        <SortHeader label="teOPR" k="teOpr" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} title="Teleop OPR" />
                        <SortHeader label="DPR" k="bdpr" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} title="Puntos permitidos (menor es mejor)" />
                        <SortHeader label="CCWM" k="bccwm" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} title="Contribución neta al margen" />
                        <SortHeader label="Piso–Techo" k="floor" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} title="Consistencia min–max y desviación estándar" />
                        <SortHeader label="SOS/Luck" k="luck" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} title="Fuerza de calendario (Aliados vs Rivales)" />
                        <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          W-L-T
                        </th>
                      </>
                    )}

                    {preset === 'biobuzz' && (
                      <>
                        <SortHeader label="EPA Net" k="epa" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <SortHeader label="Auto" k="auto" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <SortHeader label="Teleop" k="tele" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <SortHeader label="Balancín" k="balancin" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <SortHeader label="Flor" k="flor" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <SortHeader label="Rel%" k="reliability" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <SortHeader label="Faltas" k="fouls" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                      </>
                    )}

                    {preset === 'toa' && (
                      <>
                        <SortHeader label="EPA Scout" k="epa" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <SortHeader label="BOPR" k="npOpr" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          TOA npOPR
                        </th>
                        <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Δ Scout-TOA
                        </th>
                        <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Sesgo
                        </th>
                        <SortHeader label="Rel%" k="reliability" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#23283D]/60 tabular">
                  {filteredTeams.map((t) => {
                    const cls = classificationByTeam.get(t.team);
                    const role = detectRobotRole(t);
                    const tag = (picklistMap.get(t.team)?.tag || 'none') as PickTag;
                    const tagMeta = PICK_TAG_META[tag];
                    const name = getTeamDisplayName(t);
                    const npOpr = getTeamNpOpr(t);
                    const auOpr = getTeamAutoOpr(t);
                    const teOpr = getTeamTeleOpr(t);
                    const dpr = t.bopr?.bdpr ?? t.timestone?.dpr ?? null;
                    const ccwm = t.bopr?.bccwm ?? t.timestone?.ccwm ?? null;
                    const rel = getTeamReliability(t);
                    const isMine = t.team === myTeam;

                    return (
                      <tr
                        key={t.team}
                        className={cn(
                          'transition-colors hover:bg-[#131622]',
                          isMine && 'bg-purple-500/8',
                          tag === 'drafted' && 'opacity-50'
                        )}
                      >
                        <td className={cn('px-3 py-2.5 font-mono font-bold text-slate-400', sortKey === 'rank' && 'bg-purple-500/[0.04]')}>
                          #{t.ftcScout?.rank ?? t.toa?.rank ?? t.rank}
                        </td>

                        <td className={cn('px-3 py-2.5', sortKey === 'team' && 'bg-purple-500/[0.04]')}>
                          <Link href={`${base}/team/${t.team}`} className="group block">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-black text-white group-hover:text-purple-300 transition-colors">
                                {t.team}
                              </span>
                              {isMine && (
                                <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[9px] font-black text-purple-300">
                                  TÚ
                                </span>
                              )}
                              <span
                                className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                                style={{ color: role.color, background: role.bg }}
                              >
                                {role.role}
                              </span>
                              {t.pit && (
                                <span title="Tiene Pit Scouting" className="text-sky-400">
                                  <Camera className="h-3 w-3" aria-hidden="true" />
                                </span>
                              )}
                            </div>
                            {name && (
                              <div className="truncate text-[11px] text-slate-400 max-w-[210px]">
                                {name}
                              </div>
                            )}
                          </Link>
                        </td>

                        <td className="px-2 py-2.5">
                          <button
                            type="button"
                            onClick={() => cyclePickTag(t.team)}
                            title="Clic para rotar etiqueta en Neon Picklist"
                            className="rounded-md border px-2 py-1 text-[10px] font-bold cursor-pointer transition-transform active:scale-95 whitespace-nowrap"
                            style={{
                              color: tagMeta.color,
                              borderColor: tagMeta.border,
                              background: tagMeta.bg,
                            }}
                          >
                            {tagMeta.label}
                          </button>
                        </td>

                        <td className={cn('px-3 py-2.5', sortKey === 'classScore' && 'bg-purple-500/[0.04]')}>
                          {cls && (
                            <span
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-black"
                              style={{ color: cls.tierColor, background: cls.tierBg }}
                            >
                              {cls.tier} <span className="font-mono font-bold">{cls.score}</span>
                            </span>
                          )}
                        </td>

                        {preset === 'ftsee' && (
                          <>
                            <td className={cn('px-3 py-2.5 text-right', sortKey === 'npOpr' && 'bg-purple-500/[0.04]')}>
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <PercentilePill percentile={t.percentiles?.npOpr} compact />
                                <span className="font-mono font-black text-sky-300">
                                  {npOpr !== null ? npOpr.toFixed(1) : '—'}
                                </span>
                              </div>
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-200', sortKey === 'auOpr' && 'bg-purple-500/[0.04]')}>
                              {auOpr !== null ? auOpr.toFixed(1) : '—'}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-200', sortKey === 'teOpr' && 'bg-purple-500/[0.04]')}>
                              {teOpr !== null ? teOpr.toFixed(1) : '—'}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-300', sortKey === 'bdpr' && 'bg-purple-500/[0.04]')}>
                              {dpr !== null ? dpr.toFixed(1) : '—'}
                            </td>
                            <td
                              className={cn(
                                'px-3 py-2.5 text-right font-mono font-bold',
                                sortKey === 'bccwm' && 'bg-purple-500/[0.04]',
                                ccwm !== null && ccwm > 0
                                  ? 'text-emerald-400'
                                  : ccwm !== null && ccwm < 0
                                    ? 'text-rose-400'
                                    : 'text-slate-400'
                              )}
                            >
                              {ccwm !== null ? (ccwm > 0 ? `+${ccwm.toFixed(1)}` : ccwm.toFixed(1)) : '—'}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-300', sortKey === 'floor' && 'bg-purple-500/[0.04]')}>
                              {t.consistency ? (
                                <span title={`σ=${t.consistency.stdDev} · ${t.consistency.label}`}>
                                  {t.consistency.floor}–{t.consistency.ceiling}{' '}
                                  <span className="text-[10px] text-slate-500">
                                    σ{t.consistency.stdDev.toFixed(0)}
                                  </span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right', sortKey === 'luck' && 'bg-purple-500/[0.04]')}>
                              {t.scheduleLuck ? (
                                <span
                                  title={`Aliados ${t.scheduleLuck.allyAvg} vs Rivales ${t.scheduleLuck.oppAvg}`}
                                  className={cn(
                                    'rounded px-1.5 py-0.5 font-mono text-[10px] font-bold',
                                    t.scheduleLuck.label === 'Fácil'
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : t.scheduleLuck.label === 'Duro'
                                        ? 'bg-rose-500/15 text-rose-300'
                                        : 'bg-[#1A1E2E] text-slate-300'
                                  )}
                                >
                                  {t.scheduleLuck.luckDelta > 0
                                    ? `+${t.scheduleLuck.luckDelta}`
                                    : t.scheduleLuck.luckDelta}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                              {getTeamRecord(t)}
                            </td>
                          </>
                        )}

                        {preset === 'biobuzz' && (
                          <>
                            <td className={cn('px-3 py-2.5 text-right font-mono font-black text-white', sortKey === 'epa' && 'bg-purple-500/[0.04]')}>
                              {getTeamEpa(t).toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-purple-300', sortKey === 'auto' && 'bg-purple-500/[0.04]')}>
                              {t.autoAvg.toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-sky-300', sortKey === 'tele' && 'bg-purple-500/[0.04]')}>
                              {t.teleAvg.toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-blue-300', sortKey === 'balancin' && 'bg-purple-500/[0.04]')}>
                              {(t.balancinAutoAvg + t.balancinTeleAvg).toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-rose-300', sortKey === 'flor' && 'bg-purple-500/[0.04]')}>
                              {t.florAvg.toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-emerald-400', sortKey === 'reliability' && 'bg-purple-500/[0.04]')}>
                              {rel !== null ? `${rel.toFixed(0)}%` : '—'}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-amber-300', sortKey === 'fouls' && 'bg-purple-500/[0.04]')}>
                              {t.matchesPlayed > 0 ? t.foulsAvg.toFixed(1) : '—'}
                            </td>
                          </>
                        )}

                        {preset === 'toa' && (
                          <>
                            <td className={cn('px-3 py-2.5 text-right font-mono font-bold text-white', sortKey === 'epa' && 'bg-purple-500/[0.04]')}>
                              {t.epaNetAvg.toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-sky-300', sortKey === 'npOpr' && 'bg-purple-500/[0.04]')}>
                              {t.bopr?.bopr !== undefined ? t.bopr.bopr.toFixed(1) : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-amber-300">
                              {t.toa?.toaNpOpr !== undefined ? t.toa.toaNpOpr.toFixed(1) : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono">
                              {t.crossCheck?.deltaScoutVsToa !== null &&
                              t.crossCheck?.deltaScoutVsToa !== undefined
                                ? t.crossCheck.deltaScoutVsToa.toFixed(1)
                                : '—'}
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge
                                variant={
                                  t.crossCheck?.biasTag === 'verificado'
                                    ? 'emerald'
                                    : t.crossCheck?.biasTag === 'subvaluado'
                                      ? 'cyan'
                                      : t.crossCheck?.biasTag === 'inflado'
                                        ? 'rose'
                                        : 'default'
                                }
                              >
                                {t.crossCheck?.biasTag || 'sin_cruce'}
                              </Badge>
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-emerald-400', sortKey === 'reliability' && 'bg-purple-500/[0.04]')}>
                              {rel !== null ? `${rel.toFixed(0)}%` : '—'}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            {filteredTeams.map((t) => {
              const cls = classificationByTeam.get(t.team);
              const role = detectRobotRole(t);
              const tag = (picklistMap.get(t.team)?.tag || 'none') as PickTag;
              const tagMeta = PICK_TAG_META[tag];
              const npOpr = getTeamNpOpr(t);
              const auOpr = getTeamAutoOpr(t);
              const rel = getTeamReliability(t);
              return (
                <Card
                  key={t.team}
                  className={cn(
                    'p-3 cv-row',
                    t.team === myTeam && 'border-purple-500/50',
                    tag === 'drafted' && 'opacity-55'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`${base}/team/${t.team}`} className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-slate-500">
                          #{t.ftcScout?.rank ?? t.rank}
                        </span>
                        <span className="font-mono text-base font-black text-white">{t.team}</span>
                        {cls && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-black"
                            style={{ color: cls.tierColor, background: cls.tierBg }}
                          >
                            {cls.tier} {cls.score}
                          </span>
                        )}
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ color: role.color, background: role.bg }}
                        >
                          {role.role}
                        </span>
                        <PercentilePill percentile={t.percentiles?.npOpr} compact />
                      </div>
                      {getTeamDisplayName(t) && (
                        <div className="mt-0.5 truncate text-xs text-slate-400">
                          {getTeamDisplayName(t)}
                        </div>
                      )}
                    </Link>

                    <button
                      type="button"
                      onClick={() => cyclePickTag(t.team)}
                      className="rounded-md border px-2 py-1 text-[10px] font-bold shrink-0 cursor-pointer"
                      style={{ color: tagMeta.color, borderColor: tagMeta.border, background: tagMeta.bg }}
                    >
                      {tagMeta.label}
                    </button>
                  </div>

                  <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center tabular">
                    <div className="rounded bg-[#131622] px-1.5 py-1">
                      <div className="text-[9px] text-slate-400">npOPR</div>
                      <div className="font-mono text-xs font-black text-sky-300">
                        {npOpr !== null ? npOpr.toFixed(1) : '—'}
                      </div>
                    </div>
                    <div className="rounded bg-[#131622] px-1.5 py-1">
                      <div className="text-[9px] text-slate-400">EPA</div>
                      <div className="font-mono text-xs font-bold text-white">
                        {getTeamEpa(t).toFixed(1)}
                      </div>
                    </div>
                    <div className="rounded bg-[#131622] px-1.5 py-1">
                      <div className="text-[9px] text-slate-400">Auto</div>
                      <div className="font-mono text-xs font-bold text-purple-300">
                        {auOpr !== null ? auOpr.toFixed(1) : t.autoAvg.toFixed(1)}
                      </div>
                    </div>
                    <div className="rounded bg-[#131622] px-1.5 py-1">
                      <div className="text-[9px] text-slate-400">Rel%</div>
                      <div className="font-mono text-xs font-bold text-emerald-400">
                        {rel !== null ? `${rel.toFixed(0)}%` : '—'}
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Standings Proyectados */}
      {subTab === 'standings' && (
        <Card className="overflow-hidden">
          {!payload?.timestone?.standings?.length ? (
            <div className="p-10 text-center text-xs text-slate-400">
              Sin proyección para {eventCode}. Ejecuta TS arriba.
            </div>
          ) : (
            <div className="max-h-[72vh] overflow-auto">
              <table className="w-full border-collapse text-xs tabular">
                <thead className="sticky top-0 z-20 border-b border-[#23283D] bg-[#090A0F]/95 backdrop-blur-sm text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Proy.</th>
                    <th className="px-3 py-2.5 text-left">Equipo</th>
                    <th className="px-3 py-2.5 text-right">PJ (Jug/Rest)</th>
                    <th className="px-3 py-2.5 text-right">RPs Reales</th>
                    <th className="px-3 py-2.5 text-right">RPs Totales</th>
                    <th className="px-3 py-2.5 text-right">Score Prom</th>
                    <th className="px-3 py-2.5 text-right">Rango Rank</th>
                    <th className="px-3 py-2.5 text-right">Prob. Top 4</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#23283D]/60">
                  {payload.timestone.standings.map((s) => (
                    <tr
                      key={s.team}
                      className={cn(
                        'hover:bg-[#131622]',
                        s.team === myTeam && 'bg-purple-500/10'
                      )}
                    >
                      <td className="px-3 py-2.5 font-mono font-black text-amber-300">
                        #{s.rankProyectado}
                      </td>
                      <td className="px-3 py-2.5">
                        <Link href={`${base}/team/${s.team}`} className="hover:underline">
                          <span className="font-mono font-black text-white">#{s.team}</span>{' '}
                          <span className="text-slate-400">{s.name}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                        {s.pjJugados} / {s.pjRestantes}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                        {s.rpsReales.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-sky-300">
                        {s.rpsTotales.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                        {s.scorePromedio.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-400">
                        #{s.rankMin}–#{s.rankMax}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#131622]">
                            <div
                              className="h-full bg-emerald-400"
                              style={{ width: `${Math.min(100, s.probTop4Pct)}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-emerald-300 w-10 text-right">
                            {s.probTop4Pct.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Auditoría TOA */}
      {subTab === 'audit' && (
        <Card className="overflow-hidden">
          {!payload?.toa?.audits?.length ? (
            <div className="p-10 text-center text-xs text-slate-400">
              Sin auditorías TOA en {eventCode}.
            </div>
          ) : (
            <div className="max-h-[72vh] overflow-auto">
              <table className="w-full border-collapse text-xs tabular">
                <thead className="sticky top-0 z-20 border-b border-[#23283D] bg-[#090A0F]/95 backdrop-blur-sm text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Match</th>
                    <th className="px-3 py-2.5 text-left">Alianza</th>
                    <th className="px-3 py-2.5 text-left">Equipos</th>
                    <th className="px-3 py-2.5 text-right">Oficial NP</th>
                    <th className="px-3 py-2.5 text-right">Scouting Suma</th>
                    <th className="px-3 py-2.5 text-right">Diferencia</th>
                    <th className="px-3 py-2.5 text-left">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#23283D]/60">
                  {payload.toa.audits.map((a) => (
                    <tr key={`${a.matchNum}-${a.alliance}`} className="hover:bg-[#131622]">
                      <td className="px-3 py-2.5 font-mono font-bold">
                        <Link href={`${base}/match/${a.matchNum}`} className="text-sky-300 hover:underline">
                          Q{a.matchNum}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant={a.alliance === 'ROJO' ? 'rose' : 'blue'}>{a.alliance}</Badge>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-300">
                        {a.teams.join(' · ')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-white">
                        {a.officialNpScore}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                        {a.scoutedCount > 0 ? a.scoutSumNet : '—'}
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2.5 text-right font-mono font-bold',
                          a.flagged ? 'text-amber-300' : 'text-slate-400'
                        )}
                      >
                        {a.diffNet !== null ? (a.diffNet > 0 ? `+${a.diffNet}` : a.diffNet) : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        {a.flagged ? (
                          <Badge variant="amber">
                            <AlertTriangle className="h-3 w-3" /> Revisar
                          </Badge>
                        ) : a.scoutedCount >= 2 ? (
                          <Badge variant="emerald">OK</Badge>
                        ) : (
                          <Badge>Incompleto ({a.scoutedCount}/2)</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
