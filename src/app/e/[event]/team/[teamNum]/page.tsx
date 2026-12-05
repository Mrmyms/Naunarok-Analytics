'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Camera, Check, GitCompare, Share2 } from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import DistributionBars from '@/components/DistributionBars';
import DuelComparisonBars from '@/components/DuelComparisonBars';
import RagnarokFieldHeatmap from '@/components/RagnarokFieldHeatmap';
import TeamHistoricChart from '@/components/TeamHistoricChart';
import TeamPitCard, { PitComparePanel } from '@/components/TeamPitCard';
import TeamRadarChart from '@/components/TeamRadarChart';
import {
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
import { SegmentedTabs } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';

type ProfileTab = 'resumen' | 'graficas' | 'bitacora';

export default function TeamProfilePage() {
  const params = useParams<{ event: string; teamNum: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const teamNum = parseInt(String(params?.teamNum || '0'), 10);
  const compareParam = parseInt(String(searchParams.get('compare') || '0'), 10);

  const {
    eventCode,
    season,
    payload,
    loading,
    myTeam,
    teamMap,
    classificationByTeam,
    picklistMap,
    upsertPicklist,
    cyclePickTag,
    announce,
  } = useBeyonder();

  const [subTab, setSubTab] = useState<ProfileTab>('resumen');
  const [copied, setCopied] = useState(false);

  const team = teamMap.get(teamNum) || null;
  const compareTeam =
    compareParam && compareParam !== teamNum ? teamMap.get(compareParam) || null : null;

  const pickEntry = picklistMap.get(teamNum);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const activeNote = noteDraft !== null ? noteDraft : pickEntry?.notes || '';

  const teams = useMemo(() => payload?.teams || [], [payload]);
  const base = `/e/${eventCode}`;
  const seasonSuffix = season !== 2026 ? `?season=${season}` : '';
  const seasonAmp = season !== 2026 ? `&season=${season}` : '';

  const handleCompareChange = (nextVal: string) => {
    const nextNum = Number(nextVal);
    if (nextNum > 0 && nextNum !== teamNum) {
      router.replace(`${base}/team/${teamNum}?compare=${nextNum}${seasonAmp}`);
    } else {
      router.replace(`${base}/team/${teamNum}${seasonSuffix}`);
    }
  };

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      announce(`Enlace del equipo #${teamNum} copiado`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (loading && !payload) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (!team) {
    return (
      <Card className="p-10 text-center space-y-3">
        <div className="text-sm font-bold text-slate-200">
          Equipo #{teamNum} no encontrado.
        </div>
        <Link href={`${base}/rankings`}>
          <Button variant="secondary" size="sm">
            Rankings
          </Button>
        </Link>
      </Card>
    );
  }

  const cls = classificationByTeam.get(team.team);
  const cmpCls = compareTeam ? classificationByTeam.get(compareTeam.team) : null;
  const role = detectRobotRole(team);
  const tag = (pickEntry?.tag || 'none') as PickTag;
  const tagMeta = PICK_TAG_META[tag];
  const npOpr = getTeamNpOpr(team);
  const auOpr = getTeamAutoOpr(team);
  const teOpr = getTeamTeleOpr(team);
  const rel = getTeamReliability(team);
  const name = getTeamDisplayName(team);
  const heroPhoto = team.pit?.photos?.[0];
  const myTeamData = teamMap.get(myTeam);
  const verdictParts: string[] = [role.role];
  if (team.topStartPos && team.topStartPos !== '—') verdictParts.push(`Zona ${team.topStartPos}`);
  if (rel !== null) verdictParts.push(`${rel.toFixed(0)}% Rel`);
  if (myTeamData && team.team !== myTeam) {
    if (
      team.topStartPos &&
      team.topStartPos !== '—' &&
      myTeamData.topStartPos === team.topStartPos
    ) {
      verdictParts.push(`Choque Auto vs #${myTeam}`);
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`${base}/rankings${seasonSuffix}`}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Equipos
          </Button>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#23283D] bg-[#131622] px-2.5 h-8 focus-within:ring-2 focus-within:ring-purple-400">
            <GitCompare className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />
            <select
              aria-label="Comparar equipo 1v1"
              value={compareTeam?.team || 0}
              onChange={(e) => handleCompareChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-200 focus:outline-none"
            >
              <option value={0} className="bg-[#131622] text-slate-200">
                Comparar…
              </option>
              {teams
                .filter((t) => t.team !== team.team)
                .map((t) => (
                  <option key={t.team} value={t.team} className="bg-[#131622] text-slate-200">
                    #{t.team} {getTeamDisplayName(t) ? `— ${getTeamDisplayName(t)}` : ''}
                  </option>
                ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => cyclePickTag(team.team)}
            className="h-8 rounded-lg border px-3 text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            style={{ color: tagMeta.color, borderColor: tagMeta.border, background: tagMeta.bg }}
          >
            {tagMeta.label}
          </button>

          <Button variant="cyan" size="sm" onClick={copyShareUrl}>
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Share2 className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? 'Copiado' : 'Compartir'}
          </Button>
        </div>
      </div>

      {/* Bento Team Hero Card */}
      <Card className="p-4 sm:p-5 bg-gradient-to-br from-[#131622] via-[#0E1018] to-[#0E1018] border-purple-500/30">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            {heroPhoto ? (
              <a
                href={`/api/pit/photo?id=${encodeURIComponent(heroPhoto.photoId)}${
                  heroPhoto.eventCode ? `&event=${encodeURIComponent(heroPhoto.eventCode)}` : ''
                }`}
                target="_blank"
                rel="noreferrer"
                title="Abrir foto principal de Pit"
                className="shrink-0 overflow-hidden rounded-xl border border-[#343B59] bg-[#090A0F] hover:border-purple-400 transition-colors"
              >
                <img
                  src={`/api/pit/photo?id=${encodeURIComponent(heroPhoto.photoId)}${
                    heroPhoto.eventCode ? `&event=${encodeURIComponent(heroPhoto.eventCode)}` : ''
                  }`}
                  alt={`Robot #${team.team}`}
                  width={84}
                  height={84}
                  className="h-20 w-20 sm:h-22 sm:w-22 object-cover"
                />
              </a>
            ) : (
              <div className="hidden sm:flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-[#343B59] bg-[#090A0F]/60 text-slate-400">
                <Camera className="h-5 w-5" aria-hidden="true" />
                <span className="mt-1 text-[10px] font-semibold">Sin foto</span>
              </div>
            )}

            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-2xl sm:text-3xl font-black text-white tabular">
                  #{team.team}
                </span>
                {cls && (
                  <span
                    className="rounded-lg px-2.5 py-1 text-xs font-black tabular"
                    style={{ color: cls.tierColor, background: cls.tierBg }}
                  >
                    {cls.tier} · {cls.score}
                  </span>
                )}
                <span
                  className="rounded-lg px-2 py-0.5 text-xs font-bold"
                  style={{ color: role.color, background: role.bg }}
                >
                  {role.role}
                </span>
                <PercentilePill percentile={team.percentiles?.npOpr ?? team.percentiles?.epa} />
              </div>

              {name && (
                <div className="text-base font-bold text-slate-200 truncate">
                  {name}
                </div>
              )}

              <div className="text-xs font-semibold text-purple-200/90">
                {verdictParts.join(' · ')}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular">
                <span>#{team.ftcScout?.rank ?? team.toa?.rank ?? team.rank}</span>
                <span>·</span>
                <span>{getTeamRecord(team)}</span>
                {team.ftcScout?.quickStats?.totRank && (
                  <>
                    <span>·</span>
                    <span className="text-slate-200 font-semibold">
                      Global #{team.ftcScout.quickStats.totRank} ({team.ftcScout.quickStats.totVal?.toFixed(1) ?? '—'})
                    </span>
                  </>
                )}
                {team.scheduleLuck && (
                  <>
                    <span>·</span>
                    <span>
                      SOS {team.scheduleLuck.sos} ({team.scheduleLuck.luckDelta > 0 ? `+${team.scheduleLuck.luckDelta}` : team.scheduleLuck.luckDelta})
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 tabular">
            {[
              { label: 'npOPR', val: npOpr !== null ? npOpr.toFixed(1) : '—', color: 'text-white' },
              { label: 'EPA', val: getTeamEpa(team).toFixed(1), color: 'text-slate-200' },
              { label: 'auOPR', val: auOpr !== null ? auOpr.toFixed(1) : '—', color: 'text-slate-200' },
              { label: 'teOPR', val: teOpr !== null ? teOpr.toFixed(1) : '—', color: 'text-slate-200' },
              {
                label: 'Piso–Techo',
                val: team.consistency ? `${team.consistency.floor}–${team.consistency.ceiling}` : '—',
                color: 'text-slate-200',
              },
              {
                label: 'Rel%',
                val: rel !== null ? `${rel.toFixed(0)}%` : '—',
                color: rel !== null && rel < 70 ? 'text-amber-300' : 'text-slate-200',
              },
            ].map((k) => (
              <div key={k.label} className="rounded-lg border border-[#23283D] bg-[#090A0F]/65 px-3 py-2 text-center">
                <div className="text-[10px] font-bold uppercase text-slate-400">{k.label}</div>
                <div className={`mt-0.5 font-mono text-sm sm:text-base font-black ${k.color}`}>
                  {k.val}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Sub-navigation */}
      <SegmentedTabs
        value={subTab}
        onChange={setSubTab}
        options={[
          { id: 'resumen', label: 'Resumen' },
          { id: 'graficas', label: 'Gráficas' },
          { id: 'bitacora', label: 'Matches', badge: team.history.length },
        ]}
      />

      {subTab === 'resumen' && (
        <div className="space-y-4">
          {compareTeam && (
            <div className="space-y-4">
              <DuelComparisonBars
                leftTitle={`#${team.team} (${cls?.tier || '—'})`}
                rightTitle={`#${compareTeam.team} (${cmpCls?.tier || '—'})`}
                metrics={[
                  { label: 'Clasif.', leftVal: cls?.score ?? 0, rightVal: cmpCls?.score ?? 0 },
                  { label: 'npOPR', leftVal: npOpr ?? 0, rightVal: getTeamNpOpr(compareTeam) ?? 0 },
                  { label: 'EPA', leftVal: getTeamEpa(team), rightVal: getTeamEpa(compareTeam) },
                  { label: 'Auto', leftVal: auOpr ?? team.autoAvg, rightVal: getTeamAutoOpr(compareTeam) ?? compareTeam.autoAvg },
                  { label: 'Tele', leftVal: teOpr ?? team.teleAvg, rightVal: getTeamTeleOpr(compareTeam) ?? compareTeam.teleAvg },
                  { label: 'Rel %', leftVal: rel ?? 0, rightVal: getTeamReliability(compareTeam) ?? 0, unit: '%' },
                  { label: 'Faltas', leftVal: team.foulsAvg, rightVal: compareTeam.foulsAvg, lowerIsBetter: true },
                ]}
              />
              <PitComparePanel left={team} right={compareTeam} />
            </div>
          )}

          {/* Bento Visuals: Radar + Trend visible right in Resumen */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Radar BIOBUZZ</CardTitle>
              </CardHeader>
              <CardContent className="flex justify-center">
                <TeamRadarChart team={team} compareTeam={compareTeam} allTeams={teams} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tendencia por Partido</CardTitle>
              </CardHeader>
              <CardContent>
                <TeamHistoricChart history={team.history} />
              </CardContent>
            </Card>
          </div>

          {/* 6-dimension classification breakdown */}
          {cls && (
            <Card>
              <CardHeader>
                <CardTitle>Clasificación</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 tabular">
                {[
                  { label: 'Ofensiva', val: cls.breakdown.offensive },
                  { label: 'Defensa', val: cls.breakdown.defensive },
                  { label: 'Autónomo', val: cls.breakdown.auto },
                  { label: 'Confiabilidad', val: cls.breakdown.reliability },
                  { label: 'Disciplina', val: cls.breakdown.discipline },
                  { label: 'Piloto', val: cls.breakdown.driver },
                ].map((dim) => (
                  <div key={dim.label} className="rounded-lg border border-[#23283D] bg-[#131622] p-2.5">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-slate-400">{dim.label}</span>
                      <span className="font-mono text-white">{dim.val}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#090A0F] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-500 to-sky-400"
                        style={{ width: `${dim.val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Pit Card */}
          <TeamPitCard team={team} />

          {/* Scouter Notes */}
          {team.notes.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Notas de Pista ({team.notes.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {team.notes.map((n, i) => (
                  <div
                    key={`${n.match}-${i}`}
                    className="rounded-lg border border-[#23283D] bg-[#131622] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <Link href={`${base}/match/${n.match}`} className="text-sky-300 hover:underline font-mono">
                        Q{n.match} · {n.alliance}
                      </Link>
                      <span className="text-[11px] text-slate-400">
                        {n.scouter} · {n.status}
                      </span>
                    </div>
                    {n.note && <p className="text-slate-200">{n.note}</p>}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Collaborative Strategy Note (Neon) */}
          <Card>
            <CardHeader>
              <CardTitle>Nota</CardTitle>
              {pickEntry?.updatedBy && (
                <span className="text-[11px] text-slate-400">
                  {pickEntry.updatedBy}
                </span>
              )}
            </CardHeader>
            <CardContent className="space-y-2">
              <textarea
                rows={2}
                aria-label="Nota táctica del equipo"
                value={activeNote}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Nota táctica…"
                className="w-full rounded-lg border border-[#23283D] bg-[#131622] p-3 text-xs text-white placeholder:text-slate-500 focus:border-purple-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              />
              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={async () => {
                    await upsertPicklist(team.team, { notes: activeNote });
                    setNoteDraft(null);
                    announce(`Nota de #${team.team} guardada`);
                  }}
                >
                  Guardar
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === 'graficas' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Radar BIOBUZZ</CardTitle>
            </CardHeader>
            <CardContent className="flex justify-center">
              <TeamRadarChart team={team} compareTeam={compareTeam} allTeams={teams} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Balancín vs Flor</CardTitle>
            </CardHeader>
            <CardContent>
              <DistributionBars
                autoBalPollen={team.autoHivePollenAvg}
                autoBalNectar={team.autoHiveNectarAvg}
                autoFlorPollen={team.autoFlowerPollenAvg}
                autoFlorNectar={team.autoFlowerNectarAvg}
                teleBalPollen={team.teleHivePollenAvg}
                teleBalNectar={team.teleHiveNectarAvg}
                teleFlorPollen={team.teleFlowerPollenAvg}
                teleFlorNectar={team.teleFlowerNectarAvg}
                gardenAvg={team.gardenAvg}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tendencia</CardTitle>
            </CardHeader>
            <CardContent>
              <TeamHistoricChart history={team.history} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Zonas de Inicio</CardTitle>
            </CardHeader>
            <CardContent>
              <RagnarokFieldHeatmap
                positions={team.positions}
                sidePositions={team.sidePositions}
                teamNumber={team.team}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === 'bitacora' && (
        <Card className="overflow-hidden">
          {team.history.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              Sin capturas para #{team.team}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs tabular">
                <thead className="border-b border-[#23283D] bg-[#090A0F]/80 text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Match</th>
                    <th className="px-3 py-2.5 text-left">Alianza</th>
                    <th className="px-3 py-2.5 text-left">Inicio</th>
                    <th className="px-3 py-2.5 text-right">Auto</th>
                    <th className="px-3 py-2.5 text-right">Tele</th>
                    <th className="px-3 py-2.5 text-right">Faltas</th>
                    <th className="px-3 py-2.5 text-right">Neto</th>
                    <th className="px-3 py-2.5 text-left">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#23283D]/60">
                  {team.history.map((m) => (
                    <tr key={m.id} className="hover:bg-[#131622]">
                      <td className="px-3 py-2.5 font-mono font-bold">
                        <Link href={`${base}/match/${m.match}`} className="text-sky-300 hover:underline">
                          Q{m.match}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant={m.alliance === 'ROJO' ? 'rose' : 'blue'}>{m.alliance}</Badge>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-300">{m.startPos}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-purple-300">{m.autoScore}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-sky-300">{m.teleScore}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-amber-300">{m.foulsScore}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-black text-white">{m.netScore}</td>
                      <td className="px-3 py-2.5 text-slate-300">{m.status}</td>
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
