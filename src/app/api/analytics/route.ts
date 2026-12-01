import { NextResponse } from 'next/server';
import {
  fetchMatchScoutingFromDb,
  fetchPitProfilesFromDb,
  fetchTimestoneFromDb,
  listAvailableEvents,
  resolveEventCode,
} from '@/lib/db';
import { computeBoprFromMatches, computeOprDprFromMatches } from '@/lib/opr';
import { fetchToaEventData } from '@/lib/toa';
import type {
  BiasTag,
  BoprMetrics,
  CrossCheckMetrics,
  MatchRecord,
  PitProfile,
  TeamAnalytics,
  TimestoneMatchSim,
  TimestonePayload,
  TimestoneStandingRow,
  TimestoneTeamMetric,
  ToaMatchAudit,
  ToaPayloadSummary,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

function buildTimestonePayload(
  eventCode: string,
  availableEvents: string[],
  raw: {
    teams: TimestoneTeamMetric[];
    matches: TimestoneMatchSim[];
    standings: TimestoneStandingRow[];
    updatedAt: string | null;
  }
): TimestonePayload {
  const teams = raw.teams.map((t) => ({ ...t }));
  const matches = raw.matches.map((m) => ({ ...m }));
  const standings = raw.standings.map((s) => ({ ...s }));

  const hasStoredOpr = teams.some((t) => t.opr !== null && t.opr !== undefined);
  if (!hasStoredOpr && teams.length > 0 && matches.length > 0) {
    const playedQuals = matches.filter(
      (m) =>
        m.jugado &&
        m.nivel.toUpperCase() === 'QUALS' &&
        m.red1 > 0 &&
        m.red2 > 0 &&
        m.blue1 > 0 &&
        m.blue2 > 0 &&
        m.redReal !== null &&
        m.blueReal !== null
    );
    const sourceMatches =
      playedQuals.length > 0
        ? playedQuals
        : matches.filter(
            (m) =>
              m.jugado &&
              m.red1 > 0 &&
              m.red2 > 0 &&
              m.blue1 > 0 &&
              m.blue2 > 0 &&
              m.redReal !== null &&
              m.blueReal !== null
          );
    if (sourceMatches.length > 0) {
      const computed = computeOprDprFromMatches(
        sourceMatches.map((m) => ({
          red1: m.red1,
          red2: m.red2,
          blue1: m.blue1,
          blue2: m.blue2,
          redScore: Number(m.redReal),
          blueScore: Number(m.blueReal),
        }))
      );
      teams.forEach((t) => {
        const od = computed.get(t.team);
        if (od) {
          t.opr = od.opr;
          t.dpr = od.dpr;
          t.ccwm = od.ccwm;
          t.rankOff = od.rankOff;
          t.rankDef = od.rankDef;
          t.rankCombAvg = od.rankCombAvg;
        }
      });
    }
  }

  const available = teams.length > 0 || matches.length > 0 || standings.length > 0;
  const ageMinutes =
    raw.updatedAt !== null
      ? Math.max(0, Math.round((Date.now() - Date.parse(raw.updatedAt)) / 60000))
      : null;
  const isStale = Boolean(eventCode) && (!available || ageMinutes === null || ageMinutes >= 60);

  return {
    available,
    eventCode,
    availableEvents,
    updatedAt: raw.updatedAt,
    isStale,
    ageMinutes,
    teams,
    matches,
    standings,
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedEvent = searchParams.get('event')?.trim() || undefined;

    const availableEvents = await listAvailableEvents('FTC', 2026);
    const resolvedEvent = resolveEventCode(requestedEvent, availableEvents);

    const [matches, rawTimestone, pitByTeam, toaData] = await Promise.all([
      fetchMatchScoutingFromDb(resolvedEvent, 'FTC', 2026),
      fetchTimestoneFromDb(resolvedEvent, 'FTC', 2026).catch((err) => {
        console.warn('No se pudieron cargar tablas de Timestone en Neon:', err);
        return {
          teams: [] as TimestoneTeamMetric[],
          matches: [] as TimestoneMatchSim[],
          standings: [] as TimestoneStandingRow[],
          updatedAt: null,
        };
      }),
      fetchPitProfilesFromDb(resolvedEvent, 'FTC', 2026).catch((err) => {
        console.warn('No se pudieron cargar datos de Pit Scouting en Neon:', err);
        return new Map<number, PitProfile>();
      }),
      fetchToaEventData(resolvedEvent || 'MXTLQ').catch((err) => {
        console.warn('No se pudo cargar TOA:', err);
        return {
          available: false,
          eventKey: null,
          eventName: null,
          teams: new Map(),
          rankings: new Map(),
          matches: [],
          updatedAt: null,
        };
      }),
    ]);

    const timestone = buildTimestonePayload(resolvedEvent, availableEvents, rawTimestone);
    if (toaData.available && toaData.matches.length > 0 && timestone.matches.length > 0) {
      const toaQualByNum = new Map<number, (typeof toaData.matches)[number]>();
      for (const tm of toaData.matches) {
        if (tm.level === 'QUALS' && tm.played) toaQualByNum.set(tm.matchNum, tm);
      }
      for (const sm of timestone.matches) {
        if (sm.nivel.toUpperCase() === 'QUALS' && !sm.jugado) {
          const live = toaQualByNum.get(sm.match);
          if (live && live.redScore !== null && live.blueScore !== null) {
            sm.jugado = true;
            sm.redReal = live.redScore;
            sm.blueReal = live.blueScore;
          }
        }
      }
    }
    const timestoneTeamMap = new Map<number, TimestoneTeamMetric>(
      timestone.teams.map((t) => [t.team, t])
    );

    const matchesByTeam = new Map<number, MatchRecord[]>();
    for (const m of matches) {
      const arr = matchesByTeam.get(m.team) || [];
      arr.push(m);
      matchesByTeam.set(m.team, arr);
    }

    // Compute Anti-Bias BOPR (separate from TOA OPR/npOPR) and Match Audits
    const toaQuals = toaData.available ? toaData.matches.filter((m) => m.level === 'QUALS') : [];
    const toaPlayedQuals = toaQuals.filter(
      (m) =>
        m.played &&
        m.red1 > 0 &&
        m.red2 > 0 &&
        m.blue1 > 0 &&
        m.blue2 > 0 &&
        m.redNpScore !== null &&
        m.blueNpScore !== null
    );

    let boprResult: { map: Map<number, BoprMetrics>; lambdaUsed: number } = {
      map: new Map(),
      lambdaUsed: 0,
    };

    if (toaPlayedQuals.length > 0) {
      boprResult = computeBoprFromMatches(
        toaPlayedQuals.map((m) => ({
          red1: m.red1,
          red2: m.red2,
          blue1: m.blue1,
          blue2: m.blue2,
          redNpScore: m.redNpScore!,
          blueNpScore: m.blueNpScore!,
          redAuto: m.redAuto,
          blueAuto: m.blueAuto,
          redTele: m.redTele,
          blueTele: m.blueTele,
        })),
        'toa'
      );
    } else {
      const tsPlayedQuals = timestone.matches.filter(
        (m) =>
          m.jugado &&
          m.nivel.toUpperCase() === 'QUALS' &&
          m.red1 > 0 &&
          m.red2 > 0 &&
          m.blue1 > 0 &&
          m.blue2 > 0 &&
          m.redReal !== null &&
          m.blueReal !== null
      );
      if (tsPlayedQuals.length > 0) {
        boprResult = computeBoprFromMatches(
          tsPlayedQuals.map((m) => ({
            red1: m.red1,
            red2: m.red2,
            blue1: m.blue1,
            blue2: m.blue2,
            redNpScore: Number(m.redReal),
            blueNpScore: Number(m.blueReal),
          })),
          'timestone'
        );
      }
    }

    const scoutByMatchAlliance = new Map<string, Map<number, MatchRecord[]>>();
    for (const m of matches) {
      const key = `${m.match}:${m.alliance}`;
      let perTeam = scoutByMatchAlliance.get(key);
      if (!perTeam) {
        perTeam = new Map();
        scoutByMatchAlliance.set(key, perTeam);
      }
      const list = perTeam.get(m.team) || [];
      list.push(m);
      perTeam.set(m.team, list);
    }

    const audits: ToaMatchAudit[] = [];
    const teamAuditDiffs = new Map<number, number[]>();
    const round1 = (v: number) => Math.round(v * 10) / 10;

    for (const tm of toaPlayedQuals) {
      const sides: Array<{
        alliance: 'ROJO' | 'AZUL';
        teams: number[];
        officialScore: number;
        officialNpScore: number;
        officialAuto: number | null;
        officialTele: number | null;
        officialPenalty: number;
      }> = [
        {
          alliance: 'ROJO',
          teams: [tm.red1, tm.red2],
          officialScore: tm.redScore ?? 0,
          officialNpScore: tm.redNpScore ?? 0,
          officialAuto: tm.redAuto,
          officialTele: tm.redTele,
          officialPenalty: tm.redPenalty,
        },
        {
          alliance: 'AZUL',
          teams: [tm.blue1, tm.blue2],
          officialScore: tm.blueScore ?? 0,
          officialNpScore: tm.blueNpScore ?? 0,
          officialAuto: tm.blueAuto,
          officialTele: tm.blueTele,
          officialPenalty: tm.bluePenalty,
        },
      ];

      for (const side of sides) {
        const perTeam = scoutByMatchAlliance.get(`${tm.matchNum}:${side.alliance}`);
        let scoutedCount = 0;
        let scoutSumNet = 0;
        let scoutSumAuto = 0;
        let scoutSumTele = 0;

        for (const tid of side.teams) {
          const recs = perTeam?.get(tid);
          if (!recs || recs.length === 0) continue;
          scoutedCount += 1;
          scoutSumNet += recs.reduce((s, r) => s + r.netScore, 0) / recs.length;
          scoutSumAuto += recs.reduce((s, r) => s + r.autoScore, 0) / recs.length;
          scoutSumTele += recs.reduce((s, r) => s + r.teleScore, 0) / recs.length;
        }

        const rNet = round1(scoutSumNet);
        const diffNet = scoutedCount >= 2 ? round1(rNet - side.officialNpScore) : null;
        const flagged = diffNet !== null && Math.abs(diffNet) >= 15;

        if (diffNet !== null) {
          for (const tid of side.teams) {
            const arr = teamAuditDiffs.get(tid) || [];
            arr.push(diffNet);
            teamAuditDiffs.set(tid, arr);
          }
        }

        audits.push({
          matchNum: tm.matchNum,
          alliance: side.alliance,
          teams: side.teams,
          officialScore: side.officialScore,
          officialNpScore: side.officialNpScore,
          officialAuto: side.officialAuto,
          officialTele: side.officialTele,
          officialPenalty: side.officialPenalty,
          scoutedCount,
          scoutSumNet: rNet,
          scoutSumAuto: round1(scoutSumAuto),
          scoutSumTele: round1(scoutSumTele),
          diffNet,
          flagged,
        });
      }
    }

    const LEGACY_GRID_TO_LETTER: Record<string, { side: 'red' | 'blue'; letter: string }> = {
      C1: { side: 'red', letter: 'A' },
      A1: { side: 'red', letter: 'B' },
      A2: { side: 'red', letter: 'C' },
      A6: { side: 'red', letter: 'D' },
      C6: { side: 'red', letter: 'E' },
      D6: { side: 'blue', letter: 'A' },
      F6: { side: 'blue', letter: 'B' },
      F5: { side: 'blue', letter: 'C' },
      F1: { side: 'blue', letter: 'D' },
      D1: { side: 'blue', letter: 'E' },
    };

    const buildTeamAnalytics = (teamNum: number, fallbackRank = 1): TeamAnalytics => {
      const teamMatches = [...(matchesByTeam.get(teamNum) || [])].sort((a, b) => a.match - b.match);
      const count = teamMatches.length;

      const avg = (fn: (m: MatchRecord) => number) =>
        teamMatches.length ? teamMatches.reduce((s, m) => s + fn(m), 0) / teamMatches.length : 0;

      const pct = (fn: (m: MatchRecord) => boolean) =>
        teamMatches.length ? Math.round((teamMatches.filter(fn).length / teamMatches.length) * 1000) / 10 : 0;

      const positionsCount: Record<string, number> = {};
      const sidePositionsCount: Record<string, number> = {};
      for (const m of teamMatches) {
        if (!m.startPos || m.startPos === 'Sin pos.') continue;
        const raw = m.startPos.trim();
        const upper = raw.toUpperCase();
        const side: 'red' | 'blue' = m.alliance === 'ROJO' ? 'red' : 'blue';

        if (/^[A-E]$/.test(upper)) {
          positionsCount[upper] = (positionsCount[upper] || 0) + 1;
          const sideKey = `${side}:${upper}`;
          sidePositionsCount[sideKey] = (sidePositionsCount[sideKey] || 0) + 1;
        } else {
          positionsCount[raw] = (positionsCount[raw] || 0) + 1;
          const legacyCode = upper.slice(0, 2);
          const mapped = LEGACY_GRID_TO_LETTER[legacyCode];
          if (mapped) {
            const sideKey = `${mapped.side}:${mapped.letter}`;
            sidePositionsCount[sideKey] = (sidePositionsCount[sideKey] || 0) + 1;
          }
        }
      }
      const totalPos = Object.values(positionsCount).reduce((a, b) => a + b, 0);
      const positions: Record<string, { count: number; pct: number }> = {};
      const sidePositions: Record<string, { count: number; pct: number }> = {};
      let topStartPos = '—';
      let topPosCount = 0;
      for (const [pos, c] of Object.entries(positionsCount)) {
        positions[pos] = { count: c, pct: totalPos ? Math.round((c / totalPos) * 100) : 0 };
        if (c > topPosCount) {
          topPosCount = c;
          topStartPos = pos;
        }
      }
      for (const [sideKey, c] of Object.entries(sidePositionsCount)) {
        sidePositions[sideKey] = { count: c, pct: totalPos ? Math.round((c / totalPos) * 100) : 0 };
      }

      const nets = teamMatches.map((m) => m.netScore);
      const autos = teamMatches.map((m) => m.autoScore);
      const teles = teamMatches.map((m) => m.teleScore);

      const epaNetAvg = avg((m) => m.netScore);
      const autoAvg = avg((m) => m.autoScore);
      const teleAvg = avg((m) => m.teleScore);
      const balancinAutoAvg = avg((m) => m.autoHivePollen + m.autoHiveNectar);
      const balancinTeleAvg = avg((m) => m.teleopHivePollen + m.teleopHiveNectar);
      const florAvg = avg(
        (m) => m.autoFlowerPollen + m.autoFlowerNectar + m.teleopFlowerPollen + m.teleopFlowerNectar
      );
      const gardenAvg = avg((m) => m.gardenElements);
      const flowersOwnedAvg = Math.round(avg((m) => m.flowerOwnedCount) * 10) / 10;
      const flowerControlPct = pct((m) => m.flowerOwnedCount > 0);
      const reliabilityPct = pct((m) => m.status === '100% Operativo');
      const foulsAvg = avg((m) => m.foulsScore);
      const driverAvg = teamMatches.length ? avg((m) => m.driverSkill) : 3;

      return {
        rank: fallbackRank,
        team: teamNum,
        matchesPlayed: count,
        epaNetAvg: Math.round(epaNetAvg * 10) / 10,
        autoAvg: Math.round(autoAvg * 10) / 10,
        teleAvg: Math.round(teleAvg * 10) / 10,
        balancinAutoAvg: Math.round(balancinAutoAvg * 10) / 10,
        balancinTeleAvg: Math.round(balancinTeleAvg * 10) / 10,
        florAvg: Math.round(florAvg * 10) / 10,
        gardenAvg: Math.round(gardenAvg * 10) / 10,
        flowerControlPct,
        flowersOwnedAvg,
        reliabilityPct,
        foulsAvg: Math.round(foulsAvg * 10) / 10,
        driverAvg: Math.round(driverAvg * 10) / 10,
        maxNet: nets.length ? Math.max(...nets) : 0,
        minNet: nets.length ? Math.min(...nets) : 0,
        maxAuto: autos.length ? Math.max(...autos) : 0,
        minAuto: autos.length ? Math.min(...autos) : 0,
        maxTele: teles.length ? Math.max(...teles) : 0,
        minTele: teles.length ? Math.min(...teles) : 0,
        autoHivePollenAvg: Math.round(avg((m) => m.autoHivePollen) * 10) / 10,
        autoHiveNectarAvg: Math.round(avg((m) => m.autoHiveNectar) * 10) / 10,
        autoFlowerPollenAvg: Math.round(avg((m) => m.autoFlowerPollen) * 10) / 10,
        autoFlowerNectarAvg: Math.round(avg((m) => m.autoFlowerNectar) * 10) / 10,
        teleHivePollenAvg: Math.round(avg((m) => m.teleopHivePollen) * 10) / 10,
        teleHiveNectarAvg: Math.round(avg((m) => m.teleopHiveNectar) * 10) / 10,
        teleFlowerPollenAvg: Math.round(avg((m) => m.teleopFlowerPollen) * 10) / 10,
        teleFlowerNectarAvg: Math.round(avg((m) => m.teleopFlowerNectar) * 10) / 10,
        autoLeavePct: pct((m) => m.autoLeave),
        autoParkPct: pct((m) => m.autoPark),
        endgameParkPct: pct((m) => m.teleopPark),
        bottomNectarPct: pct((m) => m.bottomNectar),
        gardenDescorePct: pct((m) => m.gardenDescore),
        swarmPtsAvg: Math.round(
          avg((m) => (m.autoLeave ? 3 : 0) + (m.autoPark ? 5 : 0) + (m.teleopPark ? 5 : 0)) * 10
        ) / 10,
        topStartPos,
        positions,
        sidePositions,
        notes: teamMatches
          .filter((m) => m.notes.trim().length > 0 || m.status !== '100% Operativo' || m.cards !== 'Ninguna')
          .map((m) => ({
            match: m.match,
            scouter: m.scouter,
            alliance: m.alliance,
            note: m.notes,
            status: m.status,
          }))
          .reverse(),
        history: teamMatches,
        timestone: timestoneTeamMap.get(teamNum),
        pit: pitByTeam.get(teamNum),
        bopr: boprResult.map.get(teamNum),
        toa: toaData.rankings.get(teamNum),
        crossCheck: (() => {
          const b = boprResult.map.get(teamNum);
          const toaOfficial = toaData.rankings.get(teamNum);
          const hasScout = teamMatches.length > 0;
          const epaRounded = Math.round(epaNetAvg * 10) / 10;
          const deltaBoprVsToa = b && toaOfficial ? round1(b.bopr - toaOfficial.toaNpOpr) : null;
          const deltaScoutVsBopr = hasScout && b ? round1(epaRounded - b.bopr) : null;
          const deltaScoutVsToa = hasScout && toaOfficial ? round1(epaRounded - toaOfficial.toaNpOpr) : null;
          let biasTag: BiasTag = 'sin_cruce';
          if (hasScout && b && toaOfficial) {
            if (epaRounded - toaOfficial.toaNpOpr >= 8) biasTag = 'subvaluado';
            else if (toaOfficial.toaNpOpr - epaRounded >= 10) biasTag = 'inflado';
            else biasTag = 'verificado';
          }
          const diffs = teamAuditDiffs.get(teamNum) || [];
          const avgAllianceDiff =
            diffs.length > 0 ? round1(diffs.reduce((s, d) => s + d, 0) / diffs.length) : null;
          return {
            deltaBoprVsToa,
            deltaScoutVsBopr,
            deltaScoutVsToa,
            biasTag,
            auditMatchesCount: diffs.length,
            avgAllianceDiff,
          } satisfies CrossCheckMetrics;
        })(),
      };
    };

    const seenTeams = new Set<number>();
    const teams: TeamAnalytics[] = [];

    for (const [teamNum] of matchesByTeam.entries()) {
      if (!seenTeams.has(teamNum)) {
        seenTeams.add(teamNum);
        teams.push(buildTeamAnalytics(teamNum, teams.length + 1));
      }
    }

    for (const [teamNum] of pitByTeam.entries()) {
      if (!seenTeams.has(teamNum)) {
        seenTeams.add(teamNum);
        teams.push(buildTeamAnalytics(teamNum, teams.length + 1));
      }
    }

    for (const [teamNum] of timestoneTeamMap.entries()) {
      if (!seenTeams.has(teamNum)) {
        seenTeams.add(teamNum);
        teams.push(buildTeamAnalytics(teamNum, teams.length + 1));
      }
    }

    for (const [teamNum] of toaData.teams.entries()) {
      if (!seenTeams.has(teamNum)) {
        seenTeams.add(teamNum);
        teams.push(buildTeamAnalytics(teamNum, teams.length + 1));
      }
    }

    teams.sort((a, b) => {
      if (a.matchesPlayed > 0 && b.matchesPlayed === 0) return -1;
      if (a.matchesPlayed === 0 && b.matchesPlayed > 0) return 1;
      const diff = b.epaNetAvg - a.epaNetAvg;
      if (Math.abs(diff) > 0.01) return diff;
      const bDiff = (b.bopr?.bopr ?? -999) - (a.bopr?.bopr ?? -999);
      if (Math.abs(bDiff) > 0.01) return bDiff;
      return a.rank - b.rank;
    });
    teams.forEach((t, idx) => {
      t.rank = idx + 1;
    });

    const toaSummary: ToaPayloadSummary = {
      available: toaData.available,
      eventKey: toaData.eventKey,
      playedQuals: toaPlayedQuals.length,
      totalQuals: toaQuals.length,
      teamsCount: toaData.teams.size,
      lambdaUsed: boprResult.lambdaUsed > 0 ? boprResult.lambdaUsed : null,
      flaggedAuditsCount: audits.filter((a) => a.flagged).length,
      audits,
      updatedAt: toaData.updatedAt,
    };

    return NextResponse.json({
      success: true,
      eventCode: resolvedEvent,
      scoutingSheet: resolvedEvent ? `neon:${resolvedEvent}` : 'neon:general',
      updatedAt: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      matchesCount: matches.length,
      teamsCount: teams.length,
      pitCount: pitByTeam.size,
      teams,
      matches,
      timestone,
      toa: toaSummary,
    });
  } catch (error: any) {
    console.error('Error en /api/analytics:', error);
    return NextResponse.json(
      {
        success: false,
        updatedAt: '',
        matchesCount: 0,
        teamsCount: 0,
        teams: [],
        matches: [],
        error: error.message || 'Error leyendo Neon Postgres',
      },
      { status: 500 }
    );
  }
}
