'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ListChecks, Sparkles, Swords, Zap } from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import AllianceMatchFinder from '@/components/AllianceMatchFinder';
import RagnarokFieldHeatmap, { type FieldMarker } from '@/components/RagnarokFieldHeatmap';
import {
  buildUnifiedMatches,
  getTeamAutoOpr,
  getTeamDisplayName,
  getTeamEpa,
  getTeamNpOpr,
  getTeamTeleOpr,
} from '@/lib/metrics';
import { detectRobotRole, type PickTag } from '@/lib/roles';
import type { TeamAnalytics } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SegmentedTabs } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';

type SimTab = 'perfect' | 'playoffs';

export default function SimulatorPage() {
  const router = useRouter();
  const {
    eventCode,
    season,
    payload,
    loading,
    myTeam,
    teamMap,
    picklistMap,
    upsertPicklist,
    picklistEntries,
  } = useBeyonder();
  const seasonSuffix = season !== 2026 ? `?season=${season}` : '';

  const [tab, setTab] = useState<SimTab>('perfect');

  const teams = useMemo(() => payload?.teams || [], [payload]);
  const matches = useMemo(() => buildUnifiedMatches(payload), [payload]);

  const [allyCap, setAllyCap] = useState<number>(0);
  const [allyPick1, setAllyPick1] = useState<number>(0);
  const [allySub, setAllySub] = useState<number>(0);
  const [opp1, setOpp1] = useState<number>(0);
  const [opp2, setOpp2] = useState<number>(0);
  const [oppSub, setOppSub] = useState<number>(0);

  useEffect(() => {
    if (teams.length === 0) return;
    const has = (n: number) => n > 0 && teamMap.has(n);
    setAllyCap((p) => (has(p) ? p : teamMap.has(myTeam) ? myTeam : teams[0].team));
    setAllyPick1((p) => (has(p) ? p : teams[1]?.team || teams[0].team));
    setOpp1((p) => (has(p) ? p : teams[2]?.team || teams[0].team));
    setOpp2((p) => (has(p) ? p : teams[3]?.team || teams[1]?.team || teams[0].team));
  }, [myTeam, teamMap, teams]);

  const loadNextMatchPreset = () => {
    const m =
      matches.find((x) => !x.played && (x.red.includes(myTeam) || x.blue.includes(myTeam))) ||
      matches.find((x) => x.red.includes(myTeam) || x.blue.includes(myTeam));
    if (!m) return;
    const isRed = m.red.includes(myTeam);
    const mine = isRed ? m.red : m.blue;
    const rival = isRed ? m.blue : m.red;
    setAllyCap(mine[0] || 0);
    setAllyPick1(mine[1] || 0);
    setAllySub(0);
    setOpp1(rival[0] || 0);
    setOpp2(rival[1] || 0);
    setOppSub(0);
  };

  const aggregateAlliance = (ids: number[]) => {
    const members = ids
      .filter((id) => id > 0)
      .map((id) => teamMap.get(id))
      .filter((t): t is TeamAnalytics => Boolean(t));
    const sum = (fn: (t: TeamAnalytics) => number) =>
      Math.round(members.reduce((s, t) => s + fn(t), 0) * 10) / 10;

    const auto = sum((t) => (t.matchesPlayed > 0 ? t.autoAvg : getTeamAutoOpr(t) ?? 0));
    const tele = sum((t) => (t.matchesPlayed > 0 ? t.teleAvg : getTeamTeleOpr(t) ?? 0));
    const net = sum((t) => getTeamNpOpr(t) ?? getTeamEpa(t));
    const fouls = sum((t) => t.foulsAvg);
    const startZones = members.map((m) => m.topStartPos).filter((z) => z && z !== '—');
    const hasCollision = startZones.length >= 2 && new Set(startZones).size < startZones.length;

    const roles = members.map((m) => detectRobotRole(m).role);
    const hasBal = roles.some((r) => r === 'BALANCÍN' || r === 'HÍBRIDO');
    const hasFlor = roles.some((r) => r === 'FLOR' || r === 'HÍBRIDO');

    return {
      members,
      auto,
      tele,
      net,
      fouls,
      hasCollision,
      synergyOk: hasBal && hasFlor && !hasCollision,
      synergyLabel:
        members.length < 2
          ? 'Faltan robots'
          : hasCollision
            ? 'Choque Auto'
            : hasBal && hasFlor
              ? 'Balancín + Flor'
              : hasBal
                ? 'Solo Balancín'
                : 'Solo Flor',
    };
  };

  const myProj = aggregateAlliance([allyCap, allyPick1, allySub]);
  const oppProj = aggregateAlliance([opp1, opp2, oppSub]);
  const diff = Math.round((myProj.net - oppProj.net) * 10) / 10;
  const winProb = Math.round((1 / (1 + Math.exp(-diff / 18))) * 100);

  const pickTagsRecord = useMemo(() => {
    const rec: Record<number, PickTag> = {};
    for (const [k, v] of picklistMap.entries()) {
      rec[k] = v.tag as PickTag;
    }
    return rec;
  }, [picklistMap]);

  const fieldMarkers: FieldMarker[] = [];
  myProj.members.forEach((m, idx) => {
    if (m.topStartPos && m.topStartPos !== '—') {
      fieldMarkers.push({ slot: `M${idx + 1}`, team: m.team, alliance: 'red', startPos: m.topStartPos });
    }
  });
  oppProj.members.forEach((m, idx) => {
    if (m.topStartPos && m.topStartPos !== '—') {
      fieldMarkers.push({ slot: `O${idx + 1}`, team: m.team, alliance: 'blue', startPos: m.topStartPos });
    }
  });

  if (loading && !payload) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
          Simulador · {eventCode}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/e/${eventCode}/picklist${seasonSuffix}`}>
            <Button variant="secondary" size="sm">
              <ListChecks className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Picklist
            </Button>
          </Link>

          <SegmentedTabs
            value={tab}
            onChange={setTab}
            options={[
              { id: 'perfect', label: 'Match Perfecto', icon: <Sparkles className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" /> },
              { id: 'playoffs', label: 'Simulador 2v2', icon: <Swords className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" /> },
            ]}
          />
        </div>
      </div>

      {tab === 'perfect' ? (
        <AllianceMatchFinder
          captain={teamMap.get(allyCap) || teamMap.get(myTeam) || teams[0] || null}
          onChangeCaptain={(num) => setAllyCap(num)}
          allTeams={teams}
          pickTags={pickTagsRecord}
          rivalProjectedNet={oppProj.members.length >= 2 ? oppProj.net : null}
          selectedPick1={allyPick1}
          selectedSub={allySub}
          excludedRivalIds={[opp1, opp2, oppSub].filter((x) => x > 0)}
          onSelectPick1={(num) => {
            setAllyPick1(num);
            upsertPicklist(num, { tag: 'top', rankOrder: picklistEntries.length + 1 });
          }}
          onSelectSub={(num) => {
            setAllySub(num);
            upsertPicklist(num, { tag: 'pick', rankOrder: picklistEntries.length + 1 });
          }}
          onSimulateAlliance={(pick1TeamNum) => {
            setAllyPick1(pick1TeamNum);
            setTab('playoffs');
          }}
          onOpenProfile={(num) => {
            router.push(`/e/${eventCode}/team/${num}`);
          }}
        />
      ) : (
        <div className="space-y-4">
          {/* Scoreboard Prediction */}
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Proyección 2v2
              </div>
              <Button variant="cyan" size="sm" onClick={loadNextMatchPreset}>
                <Zap className="h-3.5 w-3.5" aria-hidden="true" /> Próximo #{myTeam}
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center text-center tabular">
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4">
                <div className="text-xs font-bold uppercase text-rose-300">Nuestra Alianza</div>
                <div className="mt-1 font-mono text-4xl font-black text-white">
                  {myProj.net.toFixed(1)}
                </div>
                <div className="mt-1 text-[11px] text-slate-300">
                  Auto {myProj.auto.toFixed(1)} · Tele {myProj.tele.toFixed(1)}
                </div>
                <div className="mt-2">
                  <Badge variant={myProj.synergyOk ? 'emerald' : 'amber'}>
                    {myProj.hasCollision && <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                    {myProj.synergyLabel}
                  </Badge>
                </div>
              </div>

              <div className="space-y-2 px-2">
                <div className="font-mono text-sm font-black">
                  <span className="text-rose-300">{winProb}%</span>{' '}
                  <span className="text-slate-500 mx-1">Win</span>{' '}
                  <span className="text-blue-300">{100 - winProb}%</span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#131622]">
                  <div className="bg-rose-500" style={{ width: `${winProb}%` }} />
                  <div className="bg-blue-500" style={{ width: `${100 - winProb}%` }} />
                </div>
                <div className="font-mono text-xs text-slate-400">
                  {diff > 0 ? `+${diff}` : diff} pts
                </div>
              </div>

              <div className="rounded-xl border border-blue-500/35 bg-blue-500/10 p-4">
                <div className="text-xs font-bold uppercase text-blue-300">Rival</div>
                <div className="mt-1 font-mono text-4xl font-black text-white">
                  {oppProj.net.toFixed(1)}
                </div>
                <div className="mt-1 text-[11px] text-slate-300">
                  Auto {oppProj.auto.toFixed(1)} · Tele {oppProj.tele.toFixed(1)}
                </div>
                <div className="mt-2">
                  <Badge variant={oppProj.synergyOk ? 'emerald' : 'amber'}>
                    {oppProj.hasCollision && <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                    {oppProj.synergyLabel}
                  </Badge>
                </div>
              </div>
            </div>
          </Card>

          {/* Selectors + Field Map */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Alianzas</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-rose-300 uppercase">Nuestra Alianza</div>
                  {[
                    { id: 'ally-cap', label: 'Capitán', val: allyCap, set: setAllyCap, allowEmpty: false },
                    { id: 'ally-p1', label: 'Pick 1', val: allyPick1, set: setAllyPick1, allowEmpty: false },
                    { id: 'ally-sub', label: 'Backup', val: allySub, set: setAllySub, allowEmpty: true },
                  ].map((s) => (
                    <div key={s.id} className="space-y-1">
                      <label htmlFor={s.id} className="text-[11px] text-slate-400">{s.label}</label>
                      <select
                        id={s.id}
                        value={s.val}
                        onChange={(e) => s.set(Number(e.target.value))}
                        className="h-9 w-full rounded-lg border border-[#23283D] bg-[#131622] px-2.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                      >
                        {s.allowEmpty && <option value={0} className="bg-[#131622] text-slate-200">Sin backup</option>}
                        {teams.map((t) => (
                          <option key={t.team} value={t.team} className="bg-[#131622] text-slate-200">
                            #{t.team} {getTeamDisplayName(t) ? `— ${getTeamDisplayName(t)}` : ''} (
                            {(getTeamNpOpr(t) ?? getTeamEpa(t)).toFixed(1)})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-blue-300 uppercase">Rival</div>
                  {[
                    { id: 'opp-cap', label: 'Capitán Rival', val: opp1, set: setOpp1, allowEmpty: false },
                    { id: 'opp-p1', label: 'Pick 1 Rival', val: opp2, set: setOpp2, allowEmpty: false },
                    { id: 'opp-sub', label: 'Backup Rival', val: oppSub, set: setOppSub, allowEmpty: true },
                  ].map((s) => (
                    <div key={s.id} className="space-y-1">
                      <label htmlFor={s.id} className="text-[11px] text-slate-400">{s.label}</label>
                      <select
                        id={s.id}
                        value={s.val}
                        onChange={(e) => s.set(Number(e.target.value))}
                        className="h-9 w-full rounded-lg border border-[#23283D] bg-[#131622] px-2.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                      >
                        {s.allowEmpty && <option value={0} className="bg-[#131622] text-slate-200">Sin backup</option>}
                        {teams.map((t) => (
                          <option key={t.team} value={t.team} className="bg-[#131622] text-slate-200">
                            #{t.team} {getTeamDisplayName(t) ? `— ${getTeamDisplayName(t)}` : ''} (
                            {(getTeamNpOpr(t) ?? getTeamEpa(t)).toFixed(1)})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Zonas Auto</CardTitle>
              </CardHeader>
              <CardContent>
                <RagnarokFieldHeatmap markers={fieldMarkers} />
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {myProj.members.map((m) => (
                    <Link
                      key={m.team}
                      href={`/e/${eventCode}/team/${m.team}`}
                      className="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-mono text-rose-200 hover:underline"
                    >
                      #{m.team}: Zona {m.topStartPos}
                    </Link>
                  ))}
                  {oppProj.members.map((m) => (
                    <Link
                      key={m.team}
                      href={`/e/${eventCode}/team/${m.team}`}
                      className="rounded border border-blue-500/35 bg-blue-500/10 px-2 py-0.5 font-mono text-blue-200 hover:underline"
                    >
                      #{m.team}: Zona {m.topStartPos}
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
