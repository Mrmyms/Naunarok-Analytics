'use client';

import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Camera,
  GitCompare,
  HelpCircle,
  LayoutGrid,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import { EquiposScatterPlot } from '@/components/EquiposScatterPlot';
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
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PercentilePill } from '@/components/ui/percentile-pill';
import { SegmentedTabs } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

type SubTab = 'rankings' | 'standings';
type PresetId = 'ftsee' | 'biobuzz' | 'toa';
type ViewMode = 'table' | 'map';

function MiniSparkline({ history }: { history: TeamAnalytics['history'] }) {
  if (!history || history.length < 2) {
    return <span className="text-[10px] text-slate-500">—</span>;
  }
  const pts = history.slice(-5);
  const vals = pts.map((m) => m.netScore);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(1, max - min);
  const w = 48;
  const h = 18;
  const coords = pts.map((m, i) => {
    const x = 3 + (i / (pts.length - 1)) * (w - 6);
    const y = h - 3 - ((m.netScore - min) / span) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const rising = pts[pts.length - 1].netScore >= pts[0].netScore;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="inline-block align-middle" aria-hidden="true">
      <polyline
        fill="none"
        stroke={rising ? '#34D399' : '#94A3B8'}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}
type SortKey =
  | 'rank'
  | 'robotRank'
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
    season,
    payload,
    loading,
    myTeam,
    scoringProfile,
    setScoringProfile,
    classificationByTeam,
    picklistMap,
    cyclePickTag,
    openQuickPeek,
    timestoneRefreshing,
    triggerTimestoneRefresh,
  } = useBeyonder();

  const [subTab, setSubTab] = useState<SubTab>('rankings');
  const [preset, setPreset] = useState<PresetId>('ftsee');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [showGlossary, setShowGlossary] = useState(false);
  const [compareIds, setCompareIds] = useState<number[]>([]);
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
    if (sub === 'standings' || sub === 'rankings') {
      setSubTab(sub);
    }
  }, [searchParams]);

  const teams = useMemo(() => payload?.teams || [], [payload]);

  const getMetric = (t: TeamAnalytics, key: SortKey): number | null => {
    switch (key) {
      case 'rank':
        return t.ftcScout?.rank ?? t.toa?.rank ?? null;
      case 'robotRank':
        return t.rank;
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
      setSortAsc(key === 'rank' || key === 'robotRank' || key === 'team' || key === 'bdpr' || key === 'fouls');
    }
  };

  const toggleCompare = (teamNum: number) => {
    setCompareIds((prev) => {
      if (prev.includes(teamNum)) return prev.filter((id) => id !== teamNum);
      if (prev.length >= 4) return [...prev.slice(1), teamNum];
      return [...prev, teamNum];
    });
  };

  const seasonAmp = season !== 2026 ? `&season=${season}` : '';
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
          Equipos · {eventCode}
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
                  { id: 'ftsee', label: 'Rendimiento' },
                  { id: 'biobuzz', label: 'Scouting' },
                  { id: 'toa', label: 'Comparativa' },
                ]}
              />

              <SegmentedTabs
                value={viewMode}
                onChange={setViewMode}
                options={[
                  { id: 'table', label: 'Tabla', icon: <Table2 className="h-3.5 w-3.5" aria-hidden="true" /> },
                  { id: 'map', label: 'Mapa 2D', icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> },
                ]}
              />

              <button
                type="button"
                onClick={() => setShowGlossary((v) => !v)}
                aria-expanded={showGlossary}
                title="Qué significa cada métrica"
                className={cn(
                  'inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer',
                  showGlossary
                    ? 'border-purple-500/55 bg-purple-500/20 text-purple-200'
                    : 'border-[#23283D] bg-[#131622] text-slate-400 hover:text-white'
                )}
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Glosario</span>
              </button>
            </div>

            {showGlossary && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 rounded-lg border border-[#23283D] bg-[#090A0F]/80 p-2.5 text-[11px] text-slate-300">
                <div>
                  <span className="font-mono font-bold text-white">npOPR / BOPR:</span> Aporte ofensivo estimado sin faltas (Ridge sobre marcadores de alianza).
                </div>
                <div>
                  <span className="font-mono font-bold text-white">DPR / CCWM:</span> Puntos permitidos al rival (menor mejor) y margen neto de contribución.
                </div>
                <div>
                  <span className="font-mono font-bold text-white">SOS / Luck:</span> Fuerza de aliados menos fuerza de rivales (+ calendario favorable).
                </div>
                <div>
                  <span className="font-mono font-bold text-white">EPA / Rel%:</span> Promedio neto capturado en pista y % de partidos 100% operativo.
                </div>
              </div>
            )}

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

          {viewMode === 'map' ? (
            <EquiposScatterPlot
              teams={filteredTeams}
              myTeam={myTeam}
              classificationByTeam={classificationByTeam}
              onSelectTeam={openQuickPeek}
            />
          ) : (
            <>
          {/* Desktop High-Density Table */}
          <Card className="hidden md:block overflow-hidden">
            <div className="max-h-[72vh] overflow-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-20 border-b border-[#23283D] bg-[#090A0F]/95 backdrop-blur-sm">
                  <tr>
                    <th className="w-8 px-2 py-2.5 text-center text-[11px] font-bold uppercase text-slate-400">
                      Cmp
                    </th>
                    <th
                      className={cn(
                        'sticky left-0 z-30 bg-[#090A0F]/95 whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider',
                        sortKey === 'rank' ? 'text-purple-300' : 'text-slate-400'
                      )}
                    >
                      <button type="button" onClick={() => handleSort('rank')} className="inline-flex items-center gap-1 cursor-pointer hover:text-white">
                        <span>Rk</span>
                      </button>
                    </th>
                    <th
                      className={cn(
                        'sticky left-[52px] z-30 bg-[#090A0F]/95 border-r border-[#23283D]/80 whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider',
                        sortKey === 'team' ? 'text-purple-300' : 'text-slate-400'
                      )}
                    >
                      <button type="button" onClick={() => handleSort('team')} className="inline-flex items-center gap-1 cursor-pointer hover:text-white">
                        <span>Equipo</span>
                      </button>
                    </th>
                    <SortHeader
                      label="Rk Rob."
                      k="robotRank"
                      align="left"
                      sortKey={sortKey}
                      sortAsc={sortAsc}
                      onSort={handleSort}
                      title="Ranking individual del robot en el evento (EPA / BOPR)"
                    />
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
                        <th className="px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Tend.
                        </th>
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
                        <SortHeader label={payload?.program === 'FRC' ? 'Forge (Blk)' : 'Balancín'} k="balancin" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <SortHeader label={payload?.program === 'FRC' ? 'Armory (Dsc)' : 'Flor'} k="flor" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                        <th className="px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Tend.
                        </th>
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
                          TOA OPR
                        </th>
                        <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          W-L-T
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

                    const isCompared = compareIds.includes(t.team);

                    return (
                      <tr
                        key={t.team}
                        className={cn(
                          'transition-colors hover:bg-[#131622]',
                          isMine && 'bg-purple-500/8',
                          isCompared && 'bg-purple-500/12',
                          tag === 'drafted' && 'opacity-50'
                        )}
                      >
                        <td className="px-2 py-2.5 text-center">
                          <input
                            type="checkbox"
                            aria-label={`Comparar equipo #${t.team}`}
                            checked={isCompared}
                            onChange={() => toggleCompare(t.team)}
                            className="h-3.5 w-3.5 rounded border-[#343B59] bg-[#131622] accent-purple-500 cursor-pointer"
                          />
                        </td>

                        <td
                          className={cn(
                            'sticky left-0 z-10 bg-[#0E1018] px-3 py-2.5 font-mono font-bold text-slate-400',
                            sortKey === 'rank' && 'bg-[#141524]'
                          )}
                        >
                          {t.ftcScout?.rank ?? t.toa?.rank ? `#${t.ftcScout?.rank ?? t.toa?.rank}` : '—'}
                        </td>

                        <td
                          className={cn(
                            'sticky left-[52px] z-10 bg-[#0E1018] border-r border-[#23283D]/80 px-3 py-2.5',
                            sortKey === 'team' && 'bg-[#141524]'
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => openQuickPeek(t.team)}
                            className="group block text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-black text-white group-hover:text-purple-300 transition-colors">
                                {t.team}
                              </span>
                              {isMine && (
                                <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[9px] font-black text-purple-300">
                                  TÚ
                                </span>
                              )}
                              <span className="rounded border border-[#23283D] bg-[#131622] px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                                {role.role}
                              </span>
                              {t.pit && (
                                <span title="Tiene Pit Scouting" className="text-slate-400">
                                  <Camera className="h-3 w-3" aria-hidden="true" />
                                </span>
                              )}
                            </div>
                            {name && (
                              <div className="truncate text-[11px] text-slate-400 max-w-[200px]">
                                {name}
                              </div>
                            )}
                          </button>
                        </td>

                        <td
                          className={cn(
                            'px-3 py-2.5 font-mono font-bold text-purple-300',
                            sortKey === 'robotRank' && 'bg-purple-500/[0.04]'
                          )}
                        >
                          #{t.rank}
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
                                <span className="font-mono font-black text-white">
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
                                'px-3 py-2.5 text-right font-mono font-semibold text-slate-200',
                                sortKey === 'bccwm' && 'bg-purple-500/[0.04]'
                              )}
                            >
                              {ccwm !== null ? (ccwm > 0 ? `+${ccwm.toFixed(1)}` : ccwm.toFixed(1)) : '—'}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-300', sortKey === 'floor' && 'bg-purple-500/[0.04]')}>
                              {t.consistency ? (
                                <span title={`±${t.consistency.stdDev} · ${t.consistency.label}`}>
                                  {t.consistency.floor}–{t.consistency.ceiling}{' '}
                                  <span className="text-[10px] text-slate-400">
                                    ±{t.consistency.stdDev.toFixed(0)}
                                  </span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              <MiniSparkline history={t.history} />
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-300', sortKey === 'luck' && 'bg-purple-500/[0.04]')}>
                              {t.scheduleLuck ? (
                                <span title={`Aliados ${t.scheduleLuck.allyAvg} vs Rivales ${t.scheduleLuck.oppAvg}`}>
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
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-200', sortKey === 'auto' && 'bg-purple-500/[0.04]')}>
                              {t.autoAvg.toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-200', sortKey === 'tele' && 'bg-purple-500/[0.04]')}>
                              {t.teleAvg.toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-300', sortKey === 'balancin' && 'bg-purple-500/[0.04]')}>
                              {(t.balancinAutoAvg + t.balancinTeleAvg).toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-300', sortKey === 'flor' && 'bg-purple-500/[0.04]')}>
                              {t.florAvg.toFixed(1)}
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              <MiniSparkline history={t.history} />
                            </td>
                            <td
                              className={cn(
                                'px-3 py-2.5 text-right font-mono font-bold',
                                sortKey === 'reliability' && 'bg-purple-500/[0.04]',
                                rel === null ? 'text-slate-400' : rel < 70 ? 'text-amber-300' : 'text-slate-200'
                              )}
                            >
                              {rel !== null ? `${rel.toFixed(0)}%` : '—'}
                            </td>
                            <td
                              className={cn(
                                'px-3 py-2.5 text-right font-mono font-bold',
                                sortKey === 'fouls' && 'bg-purple-500/[0.04]',
                                t.matchesPlayed > 0 && t.foulsAvg > 15 ? 'text-rose-300' : 'text-slate-300'
                              )}
                            >
                              {t.matchesPlayed > 0 ? t.foulsAvg.toFixed(1) : '—'}
                            </td>
                          </>
                        )}

                        {preset === 'toa' && (
                          <>
                            <td className={cn('px-3 py-2.5 text-right font-mono font-bold text-white', sortKey === 'epa' && 'bg-purple-500/[0.04]')}>
                              {t.epaNetAvg.toFixed(1)}
                            </td>
                            <td className={cn('px-3 py-2.5 text-right font-mono text-slate-200', sortKey === 'npOpr' && 'bg-purple-500/[0.04]')}>
                              {t.bopr?.bopr !== undefined ? t.bopr.bopr.toFixed(1) : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                              {t.toa?.toaNpOpr !== undefined ? t.toa.toaNpOpr.toFixed(1) : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                              {t.toa?.toaOpr !== undefined ? t.toa.toaOpr.toFixed(1) : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                              {getTeamRecord(t)}
                            </td>
                            <td
                              className={cn(
                                'px-3 py-2.5 text-right font-mono font-bold',
                                sortKey === 'reliability' && 'bg-purple-500/[0.04]',
                                rel === null ? 'text-slate-400' : rel < 70 ? 'text-amber-300' : 'text-slate-200'
                              )}
                            >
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
              const teOpr = getTeamTeleOpr(t);
              const rel = getTeamReliability(t);

              const mobileStats =
                preset === 'ftsee'
                  ? [
                      { label: 'npOPR', val: npOpr !== null ? npOpr.toFixed(1) : '—', bold: true },
                      { label: 'auOPR', val: auOpr !== null ? auOpr.toFixed(1) : '—' },
                      { label: 'teOPR', val: teOpr !== null ? teOpr.toFixed(1) : '—' },
                      { label: 'Rel%', val: rel !== null ? `${rel.toFixed(0)}%` : '—', warn: rel !== null && rel < 70 },
                    ]
                  : preset === 'biobuzz'
                    ? [
                        { label: 'EPA', val: getTeamEpa(t).toFixed(1), bold: true },
                        { label: 'Auto', val: t.autoAvg.toFixed(1) },
                        { label: 'Tele', val: t.teleAvg.toFixed(1) },
                        { label: 'Faltas', val: t.matchesPlayed > 0 ? t.foulsAvg.toFixed(1) : '—', warn: t.matchesPlayed > 0 && t.foulsAvg > 15 },
                      ]
                    : [
                        { label: 'EPA', val: t.epaNetAvg.toFixed(1), bold: true },
                        { label: 'BOPR', val: t.bopr?.bopr !== undefined ? t.bopr.bopr.toFixed(1) : '—' },
                        { label: 'TOA np', val: t.toa?.toaNpOpr !== undefined ? t.toa.toaNpOpr.toFixed(1) : '—' },
                        { label: 'TOA OPR', val: t.toa?.toaOpr !== undefined ? t.toa.toaOpr.toFixed(1) : '—' },
                      ];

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
                    <button
                      type="button"
                      onClick={() => openQuickPeek(t.team)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-slate-400">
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
                        <span className="rounded border border-[#23283D] bg-[#131622] px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                          {role.role}
                        </span>
                        <PercentilePill percentile={t.percentiles?.npOpr} compact />
                      </div>
                      {getTeamDisplayName(t) && (
                        <div className="mt-0.5 truncate text-xs text-slate-400">
                          {getTeamDisplayName(t)}
                        </div>
                      )}
                    </button>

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
                    {mobileStats.map((st) => (
                      <div key={st.label} className="rounded bg-[#131622] px-1.5 py-1">
                        <div className="text-[9px] text-slate-400">{st.label}</div>
                        <div
                          className={cn(
                            'font-mono text-xs',
                            st.bold ? 'font-black text-white' : 'font-bold',
                            st.warn ? 'text-amber-300' : !st.bold && 'text-slate-200'
                          )}
                        >
                          {st.val}
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>
            </>
          )}

          {/* Floating Multi-Team Compare Bar */}
          {compareIds.length > 0 && (
            <div className="fixed bottom-18 md:bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 rounded-xl border border-purple-500/45 bg-[#0E1018]/95 backdrop-blur-md px-3.5 py-2 shadow-2xl">
              <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-white">
                {compareIds.map((id) => (
                  <span key={id} className="rounded bg-purple-500/20 px-2 py-0.5 text-purple-200">
                    #{id}
                  </span>
                ))}
              </div>
              {compareIds.length >= 2 && (
                <Link href={`/e/${eventCode}/team/${compareIds[0]}?compare=${compareIds[1]}${seasonAmp}`}>
                  <Button variant="primary" size="sm">
                    <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                    Comparar
                  </Button>
                </Link>
              )}
              <button
                type="button"
                onClick={() => setCompareIds([])}
                aria-label="Limpiar selección de comparación"
                className="rounded-md p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}

      {/* Standings Proyectados */}
      {subTab === 'standings' && (
        <Card className="overflow-hidden">
          {!payload?.timestone?.standings?.length ? (
            <div className="p-10 text-center space-y-3 text-xs text-slate-400">
              <div>Sin proyección Timestone para {eventCode}.</div>
              <Button
                variant="primary"
                size="sm"
                disabled={timestoneRefreshing}
                onClick={() => triggerTimestoneRefresh(false)}
              >
                {timestoneRefreshing ? 'Ejecutando Timestone…' : 'Ejecutar Timestone'}
              </Button>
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
                        <button
                          type="button"
                          onClick={() => openQuickPeek(s.team)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <span className="font-mono font-black text-white">#{s.team}</span>{' '}
                          <span className="text-slate-400">{s.name}</span>
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                        {s.pjJugados} / {s.pjRestantes}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                        {s.rpsReales.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-white">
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
                              className="h-full bg-purple-400"
                              style={{ width: `${Math.min(100, s.probTop4Pct)}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-slate-200 w-10 text-right">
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
    </div>
  );
}
