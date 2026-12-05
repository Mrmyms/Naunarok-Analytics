'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Share2,
  Swords,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import RagnarokFieldHeatmap, { type FieldMarker } from '@/components/RagnarokFieldHeatmap';
import {
  buildUnifiedMatches,
  getTeamAutoOpr,
  getTeamDisplayName,
  getTeamEpa,
  getTeamNpOpr,
  getTeamReliability,
  getTeamTeleOpr,
} from '@/lib/metrics';
import { detectRobotRole } from '@/lib/roles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

export default function MatchBreakdownPage() {
  const params = useParams<{ event: string; matchNum: string }>();
  const matchNum = parseInt(String(params?.matchNum || '1'), 10);

  const { eventCode, payload, loading, myTeam, teamMap, announce } = useBeyonder();
  const [copied, setCopied] = useState(false);

  const allMatches = useMemo(() => buildUnifiedMatches(payload), [payload]);
  const match = useMemo(
    () => allMatches.find((m) => m.matchNum === matchNum) || null,
    [allMatches, matchNum]
  );

  const scoutRecords = useMemo(
    () => (payload?.matches || []).filter((r) => r.match === matchNum),
    [payload?.matches, matchNum]
  );

  const base = `/e/${eventCode}`;

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      announce(`Enlace del match ${matchNum} copiado`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (loading && !payload) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!match) {
    return (
      <Card className="p-10 text-center space-y-3">
        <div className="text-sm font-bold text-slate-200">
          Match #{matchNum} no encontrado.
        </div>
        <Link href={`${base}/matches`}>
          <Button variant="secondary" size="sm">
            Horario
          </Button>
        </Link>
      </Card>
    );
  }

  const rs = match.scheduleMatch?.scores?.red;
  const bs = match.scheduleMatch?.scores?.blue;
  const hasPhaseBreakdown = Boolean(rs && bs && (rs.autoPoints !== null || rs.dcPoints !== null));

  const fieldMarkers: FieldMarker[] = [];
  match.red.forEach((tid, idx) => {
    const rec = scoutRecords.find((r) => r.team === tid && r.alliance === 'ROJO');
    const pos = rec?.startPos && rec.startPos !== 'Sin pos.' ? rec.startPos : teamMap.get(tid)?.topStartPos;
    if (pos && pos !== '—') {
      fieldMarkers.push({ slot: `R${idx + 1}`, team: tid, alliance: 'red', startPos: pos });
    }
  });
  match.blue.forEach((tid, idx) => {
    const rec = scoutRecords.find((r) => r.team === tid && r.alliance === 'AZUL');
    const pos = rec?.startPos && rec.startPos !== 'Sin pos.' ? rec.startPos : teamMap.get(tid)?.topStartPos;
    if (pos && pos !== '—') {
      fieldMarkers.push({ slot: `B${idx + 1}`, team: tid, alliance: 'blue', startPos: pos });
    }
  });

  const prevMatch = allMatches.filter((m) => m.matchNum < matchNum).slice(-1)[0];
  const nextMatch = allMatches.find((m) => m.matchNum > matchNum);

  const renderTeamCard = (tid: number, side: 'red' | 'blue') => {
    const t = teamMap.get(tid);
    const rec = scoutRecords.find((r) => r.team === tid);
    const role = t ? detectRobotRole(t) : null;
    const npOpr = getTeamNpOpr(t);
    const rel = getTeamReliability(t);
    const teamName = getTeamDisplayName(t);
    return (
      <Card
        key={`${side}-${tid}`}
        className={cn(
          'p-3.5',
          side === 'red' ? 'border-rose-500/30' : 'border-blue-500/30',
          tid === myTeam && 'ring-1 ring-purple-400/70'
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <Link
              href={`${base}/team/${tid}`}
              className="font-mono text-base font-black text-white hover:text-purple-300"
            >
              #{tid}
            </Link>
            {teamName && (
              <div className="text-xs text-slate-400 truncate max-w-[200px]">
                {teamName}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {role && (
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                style={{ color: role.color, background: role.bg }}
              >
                {role.role}
              </span>
            )}
            <Badge variant={side === 'red' ? 'rose' : 'blue'}>
              {side === 'red' ? 'Rojo' : 'Azul'}
            </Badge>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center tabular">
          <div className="rounded bg-[#131622] p-1.5">
            <div className="text-[9px] text-slate-400">npOPR</div>
            <div className="font-mono text-xs font-black text-sky-300">
              {npOpr !== null ? npOpr.toFixed(1) : '—'}
            </div>
          </div>
          <div className="rounded bg-[#131622] p-1.5">
            <div className="text-[9px] text-slate-400">Auto</div>
            <div className="font-mono text-xs font-bold text-purple-300">
              {(getTeamAutoOpr(t) ?? t?.autoAvg ?? 0).toFixed(1)}
            </div>
          </div>
          <div className="rounded bg-[#131622] p-1.5">
            <div className="text-[9px] text-slate-400">Tele</div>
            <div className="font-mono text-xs font-bold text-slate-200">
              {(getTeamTeleOpr(t) ?? t?.teleAvg ?? 0).toFixed(1)}
            </div>
          </div>
          <div className="rounded bg-[#131622] p-1.5">
            <div className="text-[9px] text-slate-400">Rel%</div>
            <div className="font-mono text-xs font-bold text-emerald-400">
              {rel !== null ? `${rel.toFixed(0)}%` : '—'}
            </div>
          </div>
        </div>

        {rec ? (
          <div className="mt-2.5 rounded-lg border border-[#23283D] bg-[#090A0F]/60 p-2 text-[11px] space-y-1">
            <div className="flex items-center justify-between text-slate-300 font-semibold tabular">
              <span>Scout: {rec.netScore} pts</span>
              <span className="text-sky-300">Zona {rec.startPos}</span>
            </div>
            {rec.notes && <div className="text-slate-400">&ldquo;{rec.notes}&rdquo;</div>}
          </div>
        ) : (
          <div className="mt-2.5 text-[11px] text-slate-500">
            {t?.topStartPos && t.topStartPos !== '—'
              ? `Zona ${t.topStartPos} · EPA ${t ? getTeamEpa(t).toFixed(1) : '—'}`
              : `EPA ${t ? getTeamEpa(t).toFixed(1) : '—'}`}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link href={`${base}/matches`}>
            <Button variant="ghost" size="lg" className="px-4 font-bold">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Horario
            </Button>
          </Link>
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-purple-400" aria-hidden="true" />
            <h1 className="text-lg sm:text-xl font-black text-white">
              {match.isQual ? `Qualification #${match.matchNum}` : `${match.level} #${match.matchNum}`}
            </h1>
            <Badge variant={match.played ? 'emerald' : 'amber'}>
              {match.played ? 'Jugado' : 'Próximo'}
            </Badge>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {prevMatch && (
            <Link href={`${base}/match/${prevMatch.matchNum}`}>
              <Button variant="secondary" size="lg" className="h-11 px-5 text-sm sm:text-base font-extrabold">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> M{prevMatch.matchNum}
              </Button>
            </Link>
          )}
          {nextMatch && (
            <Link href={`${base}/match/${nextMatch.matchNum}`}>
              <Button variant="secondary" size="lg" className="h-11 px-5 text-sm sm:text-base font-extrabold">
                M{nextMatch.matchNum} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          )}
          <Button variant="cyan" size="lg" className="h-11 px-4 font-bold" onClick={copyShareUrl}>
            {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Share2 className="h-4 w-4" aria-hidden="true" />}
            {copied ? 'Copiado' : 'Compartir'}
          </Button>
        </div>
      </div>

      {/* Scoreboard Hero */}
      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-4 text-center tabular">
          {/* Red */}
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
              Rojo
            </div>
            <div className="mt-1 font-mono text-4xl font-black text-white">
              {match.played ? match.redScore ?? '—' : match.redEst?.toFixed(0) ?? '—'}
            </div>
            <div className="mt-1 text-[11px] text-slate-300">
              {match.played
                ? `NP: ${match.redNpScore ?? '—'}${match.redEst !== null ? ` · Est: ${match.redEst.toFixed(0)}` : ''}`
                : 'Proyección'}
            </div>
            {rs && (
              <div className="mt-2 flex flex-wrap justify-center gap-1">
                {rs.swarmRp && <Badge variant="emerald">Swarm RP</Badge>}
                {rs.pollinator1Rp && <Badge variant="purple">Pollinator 1 RP</Badge>}
                {rs.pollinator2Rp && <Badge variant="cyan">Pollinator 2 RP</Badge>}
              </div>
            )}
          </div>

          {/* Win Prob & Center */}
          <div className="space-y-3 px-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Win %
            </div>
            {match.redWinPct !== null && match.blueWinPct !== null && (
              <div className="space-y-1.5">
                <div className="flex justify-between font-mono text-sm font-black">
                  <span className="text-rose-300">{match.redWinPct.toFixed(0)}%</span>
                  <span className="text-blue-300">{match.blueWinPct.toFixed(0)}%</span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#131622]">
                  <div className="bg-rose-500" style={{ width: `${match.redWinPct}%` }} />
                  <div className="bg-blue-500" style={{ width: `${match.blueWinPct}%` }} />
                </div>
              </div>
            )}
            <div className="text-[11px] text-slate-400">
              {match.red.join(' · ')} vs {match.blue.join(' · ')}
            </div>
          </div>

          {/* Blue */}
          <div className="rounded-xl border border-blue-500/35 bg-blue-500/10 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-blue-300">
              Azul
            </div>
            <div className="mt-1 font-mono text-4xl font-black text-white">
              {match.played ? match.blueScore ?? '—' : match.blueEst?.toFixed(0) ?? '—'}
            </div>
            <div className="mt-1 text-[11px] text-slate-300">
              {match.played
                ? `NP: ${match.blueNpScore ?? '—'}${match.blueEst !== null ? ` · Est: ${match.blueEst.toFixed(0)}` : ''}`
                : 'Proyección'}
            </div>
            {bs && (
              <div className="mt-2 flex flex-wrap justify-center gap-1">
                {bs.swarmRp && <Badge variant="emerald">Swarm RP</Badge>}
                {bs.pollinator1Rp && <Badge variant="purple">Pollinator 1 RP</Badge>}
                {bs.pollinator2Rp && <Badge variant="cyan">Pollinator 2 RP</Badge>}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Official Phase Breakdown (FTCScout 2026) */}
      {hasPhaseBreakdown && rs && bs && (
        <Card>
          <CardHeader>
            <CardTitle>Desglose por Fase</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full border-collapse text-xs tabular">
              <thead className="border-b border-[#23283D] bg-[#090A0F]/60 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-2 text-right text-rose-300">Rojo</th>
                  <th className="px-4 py-2 text-center">Fase</th>
                  <th className="px-4 py-2 text-left text-blue-300">Azul</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23283D]/60">
                {[
                  { label: 'Total NP', r: rs.totalPointsNp, b: bs.totalPointsNp },
                  { label: 'Autónomo', r: rs.autoPoints, b: bs.autoPoints },
                  { label: 'Auto Leave + Park', r: (rs.autoLeavePoints ?? 0) + (rs.autoParkPoints ?? 0), b: (bs.autoLeavePoints ?? 0) + (bs.autoParkPoints ?? 0) },
                  { label: 'Auto Hive', r: rs.autoHivePoints, b: bs.autoHivePoints },
                  { label: 'Teleop', r: rs.dcPoints, b: bs.dcPoints },
                  { label: 'DC Hive', r: rs.dcHivePoints, b: bs.dcHivePoints },
                  { label: 'DC Flor', r: rs.dcFlowerPoints, b: bs.dcFlowerPoints },
                  { label: 'DC Garden', r: rs.dcGardenPoints, b: bs.dcGardenPoints },
                  { label: 'DC Park', r: rs.dcParkPoints, b: bs.dcParkPoints },
                  { label: 'Penalizaciones', r: rs.penaltyPointsByOpp, b: bs.penaltyPointsByOpp },
                ].map((row) => (
                  <tr key={row.label} className="hover:bg-[#131622]">
                    <td className="px-4 py-2 text-right font-mono font-bold text-rose-200">
                      {row.r ?? '—'}
                    </td>
                    <td className="px-4 py-2 text-center text-slate-400">{row.label}</td>
                    <td className="px-4 py-2 text-left font-mono font-bold text-blue-200">
                      {row.b ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* 4 Robot Dossiers + Field Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {match.red.map((t) => renderTeamCard(t, 'red'))}
          {match.blue.map((t) => renderTeamCard(t, 'blue'))}
        </div>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Zonas Auto</CardTitle>
          </CardHeader>
          <CardContent>
            <RagnarokFieldHeatmap markers={fieldMarkers} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
