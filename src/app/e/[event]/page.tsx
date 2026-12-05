'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ListChecks,
  Shield,
  Swords,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import RagnarokFieldHeatmap, { type FieldMarker } from '@/components/RagnarokFieldHeatmap';
import TeamHexagonChart from '@/components/TeamHexagonChart';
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
    season,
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

  const myStanding = useMemo(() => {
    return (payload?.timestone?.standings || []).find((s) => s.team === myTeam) || null;
  }, [payload?.timestone?.standings, myTeam]);

  const momentumRadar = useMemo(() => {
    const rising = teams
      .filter((t) => t.history.length >= 4)
      .map((t) => {
        const last3 = t.history.slice(-3);
        const recentAvg = last3.reduce((s, m) => s + m.netScore, 0) / last3.length;
        const delta = Math.round((recentAvg - t.epaNetAvg) * 10) / 10;
        return { team: t, recentAvg: Math.round(recentAvg * 10) / 10, delta };
      })
      .filter((x) => x.delta >= 4)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 3);

    const watchAlerts = teams
      .filter((t) => {
        const rel = getTeamReliability(t);
        return (rel !== null && rel < 70) || (t.matchesPlayed > 0 && t.foulsAvg > 15);
      })
      .slice(0, 4);

    return { rising, watchAlerts };
  }, [teams]);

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
  const seasonSuffix = season !== 2026 ? `?season=${season}` : '';
  const seasonAmp = season !== 2026 ? `&season=${season}` : '';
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

  const nextMatchMarkers: FieldMarker[] = [];
  if (nextMatch) {
    nextMatch.red.forEach((tid, idx) => {
      const pos = teamMap.get(tid)?.topStartPos;
      if (pos && pos !== '—') {
        nextMatchMarkers.push({ slot: `R${idx + 1}`, team: tid, alliance: 'red', startPos: pos });
      }
    });
    nextMatch.blue.forEach((tid, idx) => {
      const pos = teamMap.get(tid)?.topStartPos;
      if (pos && pos !== '—') {
        nextMatchMarkers.push({ slot: `B${idx + 1}`, team: tid, alliance: 'blue', startPos: pos });
      }
    });
  }

  const oppNotesInNext: Array<{ team: number; match: number; note: string; status: string }> = [];
  if (nextMatch && myAllianceInNext) {
    const opps = myAllianceInNext === 'red' ? nextMatch.blue : nextMatch.red;
    for (const tid of opps) {
      const t = teamMap.get(tid);
      const latest = t?.notes?.find((n) => n.note.trim().length > 0);
      if (latest) {
        oppNotesInNext.push({ team: tid, match: latest.match, note: latest.note, status: latest.status });
      }
      if (oppNotesInNext.length >= 2) break;
    }
  }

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
                href={`${base}/team/${myTeam}${seasonSuffix}`}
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

                {(() => {
                  const heroPhoto = myTeamData.pit?.photos?.[0];
                  const photoSrc = heroPhoto
                    ? `/api/pit/photo?id=${encodeURIComponent(heroPhoto.photoId)}${
                        heroPhoto.eventCode ? `&event=${encodeURIComponent(heroPhoto.eventCode)}` : ''
                      }`
                    : null;
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
                      <Link
                        href={`${base}/team/${myTeam}${seasonSuffix}`}
                        className="sm:col-span-5 group relative overflow-hidden rounded-xl border border-purple-500/25 bg-[#090A0F]/70 min-h-[150px] flex items-center justify-center"
                      >
                        {photoSrc ? (
                          <>
                            <img
                              src={photoSrc}
                              alt={`Robot #${myTeam}`}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#090A0F]/90 via-[#090A0F]/40 to-transparent px-2.5 py-2 flex items-center justify-between">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-200">
                                Foto Robot
                              </span>
                              <span className="text-[10px] font-mono font-bold text-purple-300">
                                #{myTeam}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1.5 p-4 text-center text-slate-500">
                            <Camera className="h-6 w-6 text-slate-600" aria-hidden="true" />
                            <span className="text-[11px] font-semibold">Sin foto de pit</span>
                          </div>
                        )}
                      </Link>

                      <div className="sm:col-span-7 rounded-xl border border-[#23283D] bg-gradient-to-br from-[#131622]/85 via-[#090A0F]/75 to-[#0E1018]/90 p-2 flex flex-col justify-center">
                        <div className="text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Fortalezas
                        </div>
                        <TeamHexagonChart team={myTeamData} allTeams={teams} />
                      </div>
                    </div>
                  );
                })()}

                {myStanding && (
                  <div className="rounded-lg border border-[#23283D] bg-[#090A0F]/60 p-2.5 space-y-1.5 tabular">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-300">
                        Ruta al Top 4 · Proy. <span className="font-mono text-amber-300">#{myStanding.rankProyectado}</span>
                      </span>
                      <span className="font-mono text-slate-300">
                        {myStanding.rpsReales.toFixed(1)} → <span className="font-bold text-white">{myStanding.rpsTotales.toFixed(1)} RP</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#131622]">
                        <div
                          className="h-full rounded-full bg-purple-500"
                          style={{ width: `${Math.min(100, myStanding.probTop4Pct)}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] font-bold text-slate-200">
                        {myStanding.probTop4Pct.toFixed(0)}% Top 4 · {myStanding.pjRestantes} rest.
                      </span>
                    </div>
                  </div>
                )}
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
                href={`${base}/match/${nextMatch.matchNum}${seasonSuffix}`}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-400/45 bg-gradient-to-r from-sky-500/20 to-purple-500/20 px-4 py-2 text-xs sm:text-sm font-extrabold text-white shadow-sm hover:border-sky-300/70 hover:from-sky-500/30 hover:to-purple-500/30 transition-all"
              >
                Ver Match <ArrowRight className="h-4 w-4 text-sky-300" aria-hidden="true" />
              </Link>
            )}
          </CardHeader>

          <CardContent>
            {!nextMatch ? (
              <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-slate-400 gap-2">
                <p>Sin matches para #{myTeam}.</p>
                <Link href={`${base}/matches${seasonSuffix}`}>
                  <Button variant="secondary" size="sm">
                    Ver horario
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                <div className="xl:col-span-7 space-y-3.5">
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

                {oppNotesInNext.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-[#23283D]/70">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Notas recientes de rivales
                    </div>
                    {oppNotesInNext.map((n, i) => (
                      <div
                        key={`${n.team}-${n.match}-${i}`}
                        className="rounded-lg border border-[#23283D] bg-[#131622] px-2.5 py-1.5 text-[11px] text-slate-300 leading-snug"
                      >
                        <button
                          type="button"
                          onClick={() => openQuickPeek(n.team)}
                          className="font-mono font-bold text-white hover:underline cursor-pointer mr-1"
                        >
                          #{n.team}
                        </button>
                        <span className="text-slate-400 mr-1">(Q{n.match}):</span>
                        <span>{n.note}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="xl:col-span-5 rounded-xl border border-[#23283D] bg-[#090A0F]/60 p-2.5">
                <div className="mb-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Zonas Auto
                </div>
                <RagnarokFieldHeatmap markers={nextMatchMarkers} />
              </div>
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
              href={`${base}/rankings${seasonSuffix}`}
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
                href={`${base}/picklist${seasonSuffix}`}
                className="text-xs font-bold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1"
              >
                Abrir <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {activePicklist.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-400">
                  Picklist vacío.{' '}
                  <Link href={`${base}/picklist${seasonSuffix}`} className="text-purple-300 font-semibold hover:underline">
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
                  href={`${base}/rankings?sub=standings${seasonAmp}`}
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

          {(momentumRadar.rising.length > 0 || momentumRadar.watchAlerts.length > 0) && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <CardTitle>Radar de Rachas</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {momentumRadar.rising.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      En racha (últimos 3 matches)
                    </div>
                    <div className="space-y-1">
                      {momentumRadar.rising.map((item) => (
                        <button
                          key={item.team.team}
                          type="button"
                          onClick={() => openQuickPeek(item.team.team)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#23283D] bg-[#131622] px-3 py-1.5 text-xs hover:border-purple-400 cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-black text-white">#{item.team.team}</span>
                            <span className="truncate text-slate-400">
                              {getTeamDisplayName(item.team)}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-emerald-300 tabular shrink-0">
                            {item.recentAvg.toFixed(0)} (+{item.delta.toFixed(0)})
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {momentumRadar.watchAlerts.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Alertas de confiabilidad / faltas
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {momentumRadar.watchAlerts.map((t) => {
                        const rel = getTeamReliability(t);
                        return (
                          <button
                            key={t.team}
                            type="button"
                            onClick={() => openQuickPeek(t.team)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-amber-200 hover:border-amber-400 cursor-pointer"
                          >
                            <span>#{t.team}</span>
                            <span className="text-amber-300/90 font-normal">
                              {rel !== null && rel < 70
                                ? `${rel.toFixed(0)}% Rel`
                                : `${t.foulsAvg.toFixed(0)} Faltas`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

    </div>
  );
}
