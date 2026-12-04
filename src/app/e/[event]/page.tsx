'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ListChecks,
  Shield,
  Swords,
  Trophy,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import {
  buildUnifiedMatches,
  getTeamAutoOpr,
  getTeamDisplayName,
  getTeamEpa,
  getTeamNpOpr,
  getTeamRecord,
  getTeamReliability,
  getTeamTeleOpr,
} from '@/lib/metrics';
import { detectRobotRole, PICK_TAG_META, type PickTag } from '@/lib/roles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PercentilePill } from '@/components/ui/percentile-pill';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

export default function CommandCenterPage() {
  const {
    eventCode,
    payload,
    loading,
    error,
    myTeam,
    teamMap,
    classificationByTeam,
    picklistEntries,
    setEventPickerOpen,
    openQuickPeek,
  } = useBeyonder();

  const teams = useMemo(() => payload?.teams || [], [payload]);
  const matches = useMemo(() => buildUnifiedMatches(payload), [payload]);

  const myTeamData = teamMap.get(myTeam) || null;
  const myCls = myTeamData ? classificationByTeam.get(myTeamData.team) : null;
  const myRole = myTeamData ? detectRobotRole(myTeamData) : null;

  const myMatches = useMemo(
    () => matches.filter((m) => m.red.includes(myTeam) || m.blue.includes(myTeam)),
    [matches, myTeam]
  );

  const nextMatch = useMemo(() => {
    const upcoming = myMatches.find((m) => !m.played);
    if (upcoming) return upcoming;
    return myMatches.length > 0 ? myMatches[myMatches.length - 1] : null;
  }, [myMatches]);

  const topLeaders = useMemo(() => {
    return [...teams]
      .sort((a, b) => (getTeamNpOpr(b) ?? getTeamEpa(b)) - (getTeamNpOpr(a) ?? getTeamEpa(a)))
      .slice(0, 6);
  }, [teams]);

  const activePicklist = useMemo(() => {
    return picklistEntries
      .filter((p) => p.tag !== 'none' && p.tag !== 'avoid')
      .sort((a, b) => a.rankOrder - b.rankOrder)
      .slice(0, 6);
  }, [picklistEntries]);

  const topStandings = useMemo(() => {
    return (payload?.timestone?.standings || []).slice(0, 6);
  }, [payload?.timestone?.standings]);

  if (loading && !payload) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-44 w-full" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (error && !payload) {
    return (
      <Card className="border-rose-500/40 bg-rose-500/10">
        <CardContent className="flex flex-col items-center justify-center py-10 text-center gap-3">
          <AlertTriangle className="h-8 w-8 text-rose-400" />
          <div className="text-sm font-bold text-rose-200">{error}</div>
          <Button variant="secondary" onClick={() => setEventPickerOpen(true)}>
            Explorar otro evento
          </Button>
        </CardContent>
      </Card>
    );
  }

  const base = `/e/${eventCode}`;
  const isExplorerOnly =
    (payload?.matchesCount ?? 0) === 0 &&
    !(payload?.timestone?.available ?? false) &&
    (payload?.ftcScout?.available ?? false);

  const myAllianceInNext = nextMatch
    ? nextMatch.red.includes(myTeam)
      ? 'red'
      : 'blue'
    : null;
  const partnerNum =
    nextMatch && myAllianceInNext
      ? (myAllianceInNext === 'red' ? nextMatch.red : nextMatch.blue).find((n) => n !== myTeam) || 0
      : 0;
  const partnerData = partnerNum ? teamMap.get(partnerNum) : undefined;
  const partnerConflict =
    Boolean(
      myTeamData?.topStartPos &&
        myTeamData.topStartPos !== '—' &&
        partnerData?.topStartPos &&
        partnerData.topStartPos === myTeamData.topStartPos
    ) ||
    Boolean(myAllianceInNext === 'red' ? nextMatch?.redAutoConflict : nextMatch?.blueAutoConflict);

  const qualsLabel = payload?.toa?.available
    ? `${payload.toa.playedQuals}/${payload.toa.totalQuals}Q`
    : matches.length > 0
      ? `${matches.filter((m) => m.played).length}/${matches.length}M`
      : '—';

  return (
    <div className="space-y-3.5">
      {/* Event Title & Inline Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-baseline gap-2 min-w-0">
          <h1 className="text-lg sm:text-xl font-black tracking-tight text-white text-balance">
            {eventCode}
          </h1>
          {payload?.ftcScout?.eventName && (
            <span className="truncate text-xs font-medium text-slate-400">
              {payload.ftcScout.eventName}
            </span>
          )}
          {isExplorerOnly && <Badge variant="cyan">FTCScout</Badge>}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-bold tabular">
          <span className="rounded-md border border-[#23283D] bg-[#0E1018] px-2 py-1 text-slate-300">
            <span className="text-white">{payload?.teamsCount ?? 0}</span> equipos
          </span>
          <span className="rounded-md border border-[#23283D] bg-[#0E1018] px-2 py-1 text-slate-300">
            <span className="text-sky-300">{payload?.matchesCount ?? 0}</span> scout
          </span>
          <span className="rounded-md border border-[#23283D] bg-[#0E1018] px-2 py-1 text-slate-300">
            <span className="text-purple-300">{payload?.pitCount ?? 0}</span> pit
          </span>
          <span className="rounded-md border border-[#23283D] bg-[#0E1018] px-2 py-1 text-emerald-400">
            {qualsLabel}
          </span>
        </div>
      </div>

      {/* Hero: Mi Equipo + Próximo Match */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Mi Equipo Snapshot */}
        <Card className="lg:col-span-5 relative overflow-hidden border-purple-500/30 bg-gradient-to-br from-[#131622] via-[#0E1018] to-[#0E1018]">
          <CardHeader className="border-[#23283D]/70">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-purple-400" aria-hidden="true" />
              <CardTitle>#{myTeam}</CardTitle>
              {myCls && (
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-black tabular"
                  style={{ color: myCls.tierColor, background: myCls.tierBg }}
                >
                  {myCls.tier} · {myCls.score}
                </span>
              )}
            </div>
            {myTeamData && (
              <Link
                href={`${base}/team/${myTeam}`}
                className="inline-flex items-center gap-1 text-xs font-bold text-purple-300 hover:text-purple-200"
              >
                Perfil <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </CardHeader>

          <CardContent>
            {!myTeamData ? (
              <div className="py-4 text-xs text-slate-400">
                <span className="font-mono font-bold text-white">#{myTeam}</span> no está en{' '}
                <span className="font-mono text-sky-300">{eventCode}</span>.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-bold text-white">
                      {getTeamDisplayName(myTeamData) || `#${myTeam}`}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-400 tabular">
                      <span>#{myTeamData.ftcScout?.rank ?? myTeamData.toa?.rank ?? myTeamData.rank}</span>
                      <span>·</span>
                      <span>{getTeamRecord(myTeamData)}</span>
                      {myRole && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ color: myRole.color, background: myRole.bg }}
                        >
                          {myRole.role}
                        </span>
                      )}
                    </div>
                  </div>
                  <PercentilePill percentile={myTeamData.percentiles?.npOpr ?? myTeamData.percentiles?.epa} />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="rounded-lg border border-[#23283D] bg-[#090A0F]/60 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">npOPR</div>
                    <div className="mt-0.5 font-mono text-base font-black text-sky-300 tabular">
                      {getTeamNpOpr(myTeamData)?.toFixed(1) ?? '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#23283D] bg-[#090A0F]/60 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">EPA</div>
                    <div className="mt-0.5 font-mono text-base font-black text-white tabular">
                      {getTeamEpa(myTeamData).toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#23283D] bg-[#090A0F]/60 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Auto / Tele</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-purple-300 tabular">
                      {(getTeamAutoOpr(myTeamData) ?? myTeamData.autoAvg).toFixed(0)} /{' '}
                      {(getTeamTeleOpr(myTeamData) ?? myTeamData.teleAvg).toFixed(0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#23283D] bg-[#090A0F]/60 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Rel%</div>
                    <div className="mt-0.5 font-mono text-base font-black text-emerald-400 tabular">
                      {getTeamReliability(myTeamData) !== null
                        ? `${getTeamReliability(myTeamData)!.toFixed(0)}%`
                        : '—'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Próximo Match / Último Match */}
        <Card className="lg:col-span-7 border-[#23283D] bg-[#0E1018]/95">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <CardTitle>
                {nextMatch
                  ? `#${myTeam} · ${nextMatch.isQual ? 'Q' : `${nextMatch.level} `}${nextMatch.matchNum}`
                  : `Match · #${myTeam}`}
              </CardTitle>
              {nextMatch && (
                <Badge variant={nextMatch.played ? 'emerald' : 'amber'}>
                  {nextMatch.played ? 'Finalizado' : 'Próximo'}
                </Badge>
              )}
            </div>
            {nextMatch && (
              <Link
                href={`${base}/match/${nextMatch.matchNum}`}
                className="inline-flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200"
              >
                Ver <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </CardHeader>

          <CardContent>
            {!nextMatch ? (
              <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-slate-400 gap-2">
                <p>Sin matches para #{myTeam}.</p>
                <Link href={`${base}/matches`}>
                  <Button variant="secondary" size="sm">
                    Ver horario
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Red */}
                  <div
                    className={cn(
                      'rounded-xl border p-3',
                      myAllianceInNext === 'red'
                        ? 'border-rose-500/55 bg-rose-500/10'
                        : 'border-rose-500/25 bg-[#131622]'
                    )}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-rose-300 uppercase">
                      <span className="inline-flex items-center gap-1.5">
                        Rojo
                        {myAllianceInNext === 'red' && (
                          <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-black text-rose-200">
                            TÚ
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-base font-black text-white tabular">
                        {nextMatch.played ? nextMatch.redScore ?? '—' : nextMatch.redEst?.toFixed(0) ?? '—'}
                        {!nextMatch.played && <span className="text-[10px] text-slate-400 ml-1">est</span>}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {nextMatch.red.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => openQuickPeek(t)}
                          className={cn(
                            'rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition-colors cursor-pointer',
                            t === myTeam
                              ? 'border-purple-400 bg-purple-500/25 text-white'
                              : 'border-[#23283D] bg-[#090A0F]/60 text-slate-200 hover:border-rose-400/50'
                          )}
                        >
                          #{t}
                          <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                            {getTeamNpOpr(teamMap.get(t))?.toFixed(0) ?? ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Blue */}
                  <div
                    className={cn(
                      'rounded-xl border p-3',
                      myAllianceInNext === 'blue'
                        ? 'border-blue-500/55 bg-blue-500/10'
                        : 'border-blue-500/25 bg-[#131622]'
                    )}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-blue-300 uppercase">
                      <span className="inline-flex items-center gap-1.5">
                        Azul
                        {myAllianceInNext === 'blue' && (
                          <span className="rounded bg-blue-500/25 px-1.5 py-0.5 text-[9px] font-black text-blue-200">
                            TÚ
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-base font-black text-white tabular">
                        {nextMatch.played ? nextMatch.blueScore ?? '—' : nextMatch.blueEst?.toFixed(0) ?? '—'}
                        {!nextMatch.played && <span className="text-[10px] text-slate-400 ml-1">est</span>}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {nextMatch.blue.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => openQuickPeek(t)}
                          className={cn(
                            'rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition-colors cursor-pointer',
                            t === myTeam
                              ? 'border-purple-400 bg-purple-500/25 text-white'
                              : 'border-[#23283D] bg-[#090A0F]/60 text-slate-200 hover:border-blue-400/50'
                          )}
                        >
                          #{t}
                          <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                            {getTeamNpOpr(teamMap.get(t))?.toFixed(0) ?? ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Win probability bar */}
                {nextMatch.redWinPct !== null && nextMatch.blueWinPct !== null && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold tabular">
                      <span className="text-rose-300">Rojo {nextMatch.redWinPct.toFixed(0)}%</span>
                      <span className="text-blue-300">{nextMatch.blueWinPct.toFixed(0)}% Azul</span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#131622]">
                      <div
                        className="bg-gradient-to-r from-rose-600 to-rose-400"
                        style={{ width: `${nextMatch.redWinPct}%` }}
                      />
                      <div
                        className="bg-gradient-to-r from-blue-400 to-blue-600"
                        style={{ width: `${nextMatch.blueWinPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {partnerNum > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-400">
                      Aliado{' '}
                      <button
                        type="button"
                        onClick={() => openQuickPeek(partnerNum)}
                        className="font-mono font-bold text-white hover:underline cursor-pointer"
                      >
                        #{partnerNum}
                      </button>
                      {partnerData?.topStartPos && partnerData.topStartPos !== '—'
                        ? ` · Zona ${partnerData.topStartPos}`
                        : ''}
                    </span>
                    {partnerConflict ? (
                      <Badge variant="amber">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Choque Auto
                      </Badge>
                    ) : (
                      <Badge variant="emerald">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Auto libre
                      </Badge>
                    )}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Leaders + Picklist + Standings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Leaders */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <CardTitle>Líderes</CardTitle>
            </div>
            <Link
              href={`${base}/rankings`}
              className="text-xs font-bold text-purple-300 hover:text-purple-200 inline-flex items-center gap-1"
            >
              Todos <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-[#23283D]/70">
              {topLeaders.map((t, idx) => {
                const cls = classificationByTeam.get(t.team);
                const opr = getTeamNpOpr(t);
                const name = getTeamDisplayName(t);
                return (
                  <button
                    key={t.team}
                    type="button"
                    onClick={() => openQuickPeek(t.team)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[#131622] transition-colors cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-5 font-mono text-xs font-bold text-slate-400 tabular">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-black text-white tabular">
                            {t.team}
                          </span>
                          {cls && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-black"
                              style={{ color: cls.tierColor, background: cls.tierBg }}
                            >
                              {cls.tier}
                            </span>
                          )}
                          <PercentilePill percentile={t.percentiles?.npOpr} compact />
                        </div>
                        {name && (
                          <div className="truncate text-[11px] text-slate-400 max-w-[200px]">
                            {name}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-right tabular">
                      <div>
                        <div className="text-[10px] text-slate-400">npOPR</div>
                        <div className="font-mono text-xs font-bold text-white">
                          {opr !== null ? opr.toFixed(1) : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">EPA</div>
                        <div className="font-mono text-xs font-bold text-slate-300">
                          {getTeamEpa(t).toFixed(1)}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Right column: Active Picklist + Projected Standings */}
        <div className="lg:col-span-6 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <CardTitle>Picklist</CardTitle>
              </div>
              <Link
                href={`${base}/picklist`}
                className="text-xs font-bold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1"
              >
                Abrir <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {activePicklist.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-400">
                  Picklist vacío.{' '}
                  <Link href={`${base}/picklist`} className="text-purple-300 font-semibold hover:underline">
                    Abrir Picklist →
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[#23283D]/70">
                  {activePicklist.map((entry, idx) => {
                    const t = teamMap.get(entry.teamNumber);
                    const meta = PICK_TAG_META[(entry.tag as PickTag) || 'none'];
                    return (
                      <button
                        key={entry.teamNumber}
                        type="button"
                        onClick={() => openQuickPeek(entry.teamNumber)}
                        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-[#131622] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-slate-400 w-5 tabular">
                            {idx + 1}.
                          </span>
                          <span className="font-mono text-sm font-black text-white">
                            #{entry.teamNumber}
                          </span>
                          <span className="truncate text-xs text-slate-400">
                            {getTeamDisplayName(t)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs font-bold text-slate-200 tabular">
                            {getTeamNpOpr(t)?.toFixed(1) ?? '—'}
                          </span>
                          <span
                            className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                            style={{ color: meta.color, borderColor: meta.border, background: meta.bg }}
                          >
                            {meta.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {topStandings.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Top Standings</CardTitle>
                <Link
                  href={`${base}/rankings?sub=standings`}
                  className="text-xs font-bold text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
                >
                  Todos <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-[#23283D]/70">
                  {topStandings.map((s) => (
                    <button
                      key={s.team}
                      type="button"
                      onClick={() => openQuickPeek(s.team)}
                      className="flex w-full items-center justify-between gap-2 px-4 py-2 text-left hover:bg-[#131622] transition-colors text-xs cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono font-black text-amber-300 w-5 tabular">
                          #{s.rankProyectado}
                        </span>
                        <span className="font-mono font-bold text-white">#{s.team}</span>
                        <span className="truncate text-slate-400">{s.name}</span>
                      </div>
                      <div className="flex items-center gap-3 tabular shrink-0">
                        <span className="text-slate-300 font-mono">{s.rpsTotales.toFixed(1)} RP</span>
                        <span className="rounded bg-[#131622] border border-[#23283D] px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-200">
                          Top4 {s.probTop4Pct.toFixed(0)}%
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
