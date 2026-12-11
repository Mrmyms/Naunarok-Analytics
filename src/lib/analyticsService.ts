import { unstable_cache } from 'next/cache';
import {
  fetchMatchScoutingFromDb,
  fetchPicklistFromDb,
  fetchPitProfilesFromDb,
  fetchTimestoneFromDb,
  listAvailableEvents,
  normalizeEventCode,
  resolveEventCode,
  type ProgramType,
} from '@/lib/db';
import {
  fetchFtcScoutEventData,
  getCachedFtcScoutEventData,
  type FtcScoutEventBundle,
} from '@/lib/ftcscout';
import { computeBoprFromMatches, computeOprDprFromMatches } from '@/lib/opr';
import {
  fetchToaEventData,
  getCachedToaEventData,
  type ToaEventData,
} from '@/lib/toa';
import type {
  AnalyticsPayload,
  BiasTag,
  BoprMetrics,
  ConsistencyMetrics,
  CrossCheckMetrics,
  EventPercentiles,
  MatchRecord,
  PicklistEntry,
  PitProfile,
  ScheduleLuckMetrics,
  TeamAnalytics,
  TimestoneMatchSim,
  TimestonePayload,
  TimestoneStandingRow,
  TimestoneTeamMetric,
  ToaMatchAudit,
  ToaPayloadSummary,
} from '@/lib/types';

function emptyToaStub(): ToaEventData {
  return {
    available: false,
    eventKey: null,
    eventName: null,
    teams: new Map(),
    rankings: new Map(),
    matches: [],
    updatedAt: null,
  };
}

function emptyFtcScoutStub(eventCode: string, season: number): FtcScoutEventBundle {
  return {
    available: false,
    eventCode,
    eventName: null,
    regionCode: null,
    season,
    teams: new Map(),
    matches: [],
  };
}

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

export async function buildAnalyticsPayload(opts: {
  requestedEvent?: string;
  program?: ProgramType;
  season?: number;
  force?: boolean;
  mode?: 'fast' | 'full';
}): Promise<AnalyticsPayload> {
  const startTotal = Date.now();
  const program: ProgramType = opts.program === 'FRC' ? 'FRC' : 'FTC';
  const season = Number.isFinite(opts.season) && (opts.season ?? 0) >= 2020 ? Number(opts.season) : 2026;
  const force = Boolean(opts.force);
  const mode = opts.mode === 'fast' ? 'fast' : 'full';

  const normalizedReq = normalizeEventCode(opts.requestedEvent);
  let preloadedAvailableEvents: string[] | null = null;
  let resolvedEvent = normalizedReq;

  if (!resolvedEvent) {
    preloadedAvailableEvents = await listAvailableEvents(program, season, force);
    resolvedEvent = resolveEventCode(undefined, preloadedAvailableEvents);
  }

  const dbStart = Date.now();
  let dbDuration = 0;
  let toaDuration = 0;
  let ftcScoutDuration = 0;

  const timedDbPromise = Promise.all([
    preloadedAvailableEvents !== null
      ? Promise.resolve(preloadedAvailableEvents)
      : listAvailableEvents(program, season, force).catch(() => [] as string[]),
    fetchMatchScoutingFromDb(resolvedEvent, program, season),
    fetchTimestoneFromDb(resolvedEvent, program, season).catch((err) => {
      console.warn('No se pudieron cargar tablas de Timestone en Neon:', err);
      return {
        teams: [] as TimestoneTeamMetric[],
        matches: [] as TimestoneMatchSim[],
        standings: [] as TimestoneStandingRow[],
        updatedAt: null,
      };
    }),
    fetchPitProfilesFromDb(resolvedEvent, program, season).catch((err) => {
      console.warn('No se pudieron cargar datos de Pit Scouting en Neon:', err);
      return new Map<number, PitProfile>();
    }),
    fetchPicklistFromDb(resolvedEvent, program, season).catch((err) => {
      console.warn('No se pudo cargar picklist_entries en Neon:', err);
      return [] as PicklistEntry[];
    }),
  ]).then((res) => {
    dbDuration = Date.now() - dbStart;
    return res;
  });

  let toaPromise: Promise<ToaEventData>;
  let ftcScoutPromise: Promise<FtcScoutEventBundle>;
  let isPartial = false;

  if (program === 'FRC') {
    toaPromise = Promise.resolve(emptyToaStub());
    ftcScoutPromise = Promise.resolve(emptyFtcScoutStub(resolvedEvent || 'MXTO', season));
  } else if (mode === 'fast' && !force) {
    const warmToa = getCachedToaEventData(resolvedEvent || 'MXTLQ', season);
    const warmFtcScout = getCachedFtcScoutEventData(resolvedEvent || 'MXTLQ', season);
    isPartial = !warmToa || !warmFtcScout;
    toaPromise = Promise.resolve(warmToa ?? emptyToaStub());
    ftcScoutPromise = Promise.resolve(
      warmFtcScout ?? emptyFtcScoutStub(resolvedEvent || 'MXTLQ', season)
    );
  } else {
    const toaStart = Date.now();
    toaPromise = fetchToaEventData(resolvedEvent || 'MXTLQ', season, force)
      .catch((err) => {
        console.warn('No se pudo cargar TOA:', err);
        return emptyToaStub();
      })
      .then((res) => {
        toaDuration = Date.now() - toaStart;
        return res;
      });

    const fsStart = Date.now();
    ftcScoutPromise = fetchFtcScoutEventData(resolvedEvent || 'MXTLQ', season, force)
      .catch((err) => {
        console.warn('No se pudo cargar FTCScout:', err);
        return emptyFtcScoutStub(resolvedEvent || 'MXTLQ', season);
      })
      .then((res) => {
        ftcScoutDuration = Date.now() - fsStart;
        return res;
      });
  }

  const [[availableEvents, matches, rawTimestone, pitByTeam, picklistEntries], toaData, ftcScoutData] =
    await Promise.all([timedDbPromise, toaPromise, ftcScoutPromise]);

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
    const ftcScoutPlayedQuals = ftcScoutData.matches.filter((m) => {
      if (!m.hasBeenPlayed) return false;
      if (!m.tournamentLevel.toUpperCase().includes('QUAL')) return false;
      const reds = m.teams.filter((tm) => tm.alliance === 'Red' && !tm.surrogate);
      const blues = m.teams.filter((tm) => tm.alliance === 'Blue' && !tm.surrogate);
      const rNp = m.scores?.red?.totalPointsNp ?? m.scores?.red?.totalPoints;
      const bNp = m.scores?.blue?.totalPointsNp ?? m.scores?.blue?.totalPoints;
      return (
        reds.length >= 2 &&
        blues.length >= 2 &&
        rNp !== null &&
        rNp !== undefined &&
        bNp !== null &&
        bNp !== undefined
      );
    });

    if (ftcScoutPlayedQuals.length > 0) {
      boprResult = computeBoprFromMatches(
        ftcScoutPlayedQuals.map((m) => {
          const reds = m.teams.filter((tm) => tm.alliance === 'Red' && !tm.surrogate);
          const blues = m.teams.filter((tm) => tm.alliance === 'Blue' && !tm.surrogate);
          return {
            red1: reds[0].teamNumber,
            red2: reds[1].teamNumber,
            blue1: blues[0].teamNumber,
            blue2: blues[1].teamNumber,
            redNpScore: Number(m.scores?.red?.totalPointsNp ?? m.scores?.red?.totalPoints ?? 0),
            blueNpScore: Number(m.scores?.blue?.totalPointsNp ?? m.scores?.blue?.totalPoints ?? 0),
            redAuto: m.scores?.red?.autoPoints ?? null,
            blueAuto: m.scores?.blue?.autoPoints ?? null,
            redTele: m.scores?.red?.dcPoints ?? null,
            blueTele: m.scores?.blue?.dcPoints ?? null,
          };
        }),
        'ftcscout'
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
            red3: m.red3,
            blue1: m.blue1,
            blue2: m.blue2,
            blue3: m.blue3,
            redNpScore: Number(m.redReal),
            blueNpScore: Number(m.blueReal),
          })),
          'timestone'
        );
      } else if (program === 'FRC' && matches.length > 0) {
        const medianVal = (vals: number[]) => {
          if (vals.length === 0) return 0;
          const sorted = [...vals].sort((a, b) => a - b);
          const mid = Math.floor(sorted.length / 2);
          return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
        };

        const byMatch = new Map<number, { red: MatchRecord[]; blue: MatchRecord[] }>();
        for (const m of matches) {
          if (m.match <= 0) continue;
          const bucket = byMatch.get(m.match) || { red: [], blue: [] };
          if (m.alliance === 'ROJO') bucket.red.push(m);
          else bucket.blue.push(m);
          byMatch.set(m.match, bucket);
        }

        const sumAllianceByTeam = (recs: MatchRecord[]) => {
          const byTeam = new Map<number, MatchRecord[]>();
          for (const r of recs) {
            const arr = byTeam.get(r.team) || [];
            arr.push(r);
            byTeam.set(r.team, arr);
          }
          let autoSum = 0;
          let teleSum = 0;
          for (const arr of byTeam.values()) {
            autoSum += medianVal(arr.map((r) => r.autoScore));
            teleSum += medianVal(arr.map((r) => r.teleScore));
          }
          return { autoSum, teleSum };
        };

        const localFrcMatches = Array.from(byMatch.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([matchNum, b]) => {
            const redTeams = Array.from(new Set(b.red.map((r) => r.team))).slice(0, 3);
            const blueTeams = Array.from(new Set(b.blue.map((r) => r.team))).slice(0, 3);
            const redTotals = sumAllianceByTeam(b.red);
            const blueTotals = sumAllianceByTeam(b.blue);
            return {
              matchNum,
              red1: redTeams[0] || 0,
              red2: redTeams[1] || 0,
              red3: redTeams[2] || 0,
              blue1: blueTeams[0] || 0,
              blue2: blueTeams[1] || 0,
              blue3: blueTeams[2] || 0,
              redAuto: redTotals.autoSum,
              redTele: redTotals.teleSum,
              blueAuto: blueTotals.autoSum,
              blueTele: blueTotals.teleSum,
              redNpScore: redTotals.autoSum + redTotals.teleSum,
              blueNpScore: blueTotals.autoSum + blueTotals.teleSum,
            };
          })
          .filter((m) => m.red1 > 0 && m.blue1 > 0);

        if (localFrcMatches.length > 0) {
          boprResult = computeBoprFromMatches(localFrcMatches, 'local', true);
          if (timestone.matches.length === 0) {
            timestone.matches = localFrcMatches.map((m) => ({
              evento: resolvedEvent,
              nivel: 'Quals',
              match: m.matchNum,
              jugado: true,
              red1: m.red1,
              red2: m.red2,
              red3: m.red3,
              blue1: m.blue1,
              blue2: m.blue2,
              blue3: m.blue3,
              redEst: m.redNpScore,
              blueEst: m.blueNpScore,
              redWinPct: m.redNpScore > m.blueNpScore ? 100 : m.redNpScore < m.blueNpScore ? 0 : 50,
              blueWinPct: m.blueNpScore > m.redNpScore ? 100 : m.blueNpScore < m.redNpScore ? 0 : 50,
              tiePct: m.redNpScore === m.blueNpScore ? 100 : 0,
              ganadorEst: m.redNpScore > m.blueNpScore ? 'ROJO' : m.blueNpScore > m.redNpScore ? 'AZUL' : 'EMPATE',
              redFloresTap: 0,
              blueFloresTap: 0,
              redAutoConflict: false,
              blueAutoConflict: false,
              redRpsEst: 0,
              blueRpsEst: 0,
              redReal: m.redNpScore,
              blueReal: m.blueNpScore,
            }));
          }
        }
      }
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
    const isHar = program === 'FRC';
    const balancinAutoAvg = isHar
      ? avg((m) => m.frcMetrics?.autoBlocks ?? 0)
      : avg((m) => m.autoHivePollen + m.autoHiveNectar);
    const balancinTeleAvg = isHar
      ? avg((m) => (m.frcMetrics?.teleBlocks ?? 0) + (m.frcMetrics?.teleBlocksDouble ?? 0))
      : avg((m) => m.teleopHivePollen + m.teleopHiveNectar);
    const florAvg = isHar
      ? avg(
          (m) =>
            (m.frcMetrics?.autoDiscsLvl1 ?? 0) +
            (m.frcMetrics?.autoDiscsLvl2 ?? 0) +
            (m.frcMetrics?.teleDiscsLvl1 ?? 0) +
            (m.frcMetrics?.teleDiscsLvl2 ?? 0)
        )
      : avg((m) => m.autoFlowerPollen + m.autoFlowerNectar + m.teleopFlowerPollen + m.teleopFlowerNectar);
    const gardenAvg = isHar
      ? avg(
          (m) =>
            (m.frcMetrics?.forgeLvl1 ?? 0) +
            (m.frcMetrics?.forgeLvl2 ?? 0) +
            (m.frcMetrics?.forgeLvl3 ?? 0)
        )
      : avg((m) => m.gardenElements);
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
      autoLeavePct: isHar ? pct((m) => Boolean(m.frcMetrics?.autoMove)) : pct((m) => m.autoLeave),
      autoParkPct: pct((m) => m.autoPark),
      endgameParkPct: isHar
        ? pct((m) => {
            const tl = m.frcMetrics?.throneLevel ?? m.frcMetrics?.endgameLevel ?? 'NONE';
            return tl === 'LVL1' || tl === 'LVL2';
          })
        : pct((m) => m.teleopPark),
      bottomNectarPct: pct((m) => m.bottomNectar),
      gardenDescorePct: pct((m) => m.gardenDescore),
      swarmPtsAvg: isHar
        ? Math.round(
            avg((m) => {
              const tl = m.frcMetrics?.throneLevel ?? m.frcMetrics?.endgameLevel ?? 'NONE';
              const coop = Boolean(m.frcMetrics?.throneCoopClimb);
              if (tl === 'LVL2') return coop ? 100 : 50;
              if (tl === 'LVL1') return coop ? 50 : 20;
              return 0;
            }) * 10
          ) / 10
        : Math.round(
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
      ftcScout: ftcScoutData.teams.get(teamNum),
      displayName:
        pitByTeam.get(teamNum)?.teamName ||
        ftcScoutData.teams.get(teamNum)?.teamName ||
        toaData.rankings.get(teamNum)?.teamName ||
        timestoneTeamMap.get(teamNum)?.name ||
        '',
      consistency: (() => {
        if (nets.length >= 2) {
          const mean = nets.reduce((s, v) => s + v, 0) / nets.length;
          const variance = nets.reduce((s, v) => s + (v - mean) ** 2, 0) / nets.length;
          const stdDev = Math.round(Math.sqrt(variance) * 10) / 10;
          const cv = mean > 1 ? Math.round((stdDev / Math.abs(mean)) * 100) : 0;
          const label: ConsistencyMetrics['label'] =
            cv <= 20 ? 'Muy Estable' : cv <= 38 ? 'Consistente' : 'Volátil';
          return {
            stdDev,
            floor: Math.min(...nets),
            ceiling: Math.max(...nets),
            cv,
            label,
          };
        }
        const fs = ftcScoutData.teams.get(teamNum);
        if (fs && fs.devNp !== null && fs.minNp !== null && fs.maxNp !== null) {
          const mean = fs.avgNp ?? fs.npOpr ?? 0;
          const stdDev = Math.round(fs.devNp * 10) / 10;
          const cv = mean > 1 ? Math.round((stdDev / Math.abs(mean)) * 100) : 0;
          const label: ConsistencyMetrics['label'] =
            cv <= 20 ? 'Muy Estable' : cv <= 38 ? 'Consistente' : 'Volátil';
          return {
            stdDev,
            floor: Math.round(fs.minNp * 10) / 10,
            ceiling: Math.round(fs.maxNp * 10) / 10,
            cv,
            label,
          };
        }
        return undefined;
      })(),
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
      ...(program === 'FRC'
        ? {
            frc: {
              autoMovePct: pct((m) => Boolean(m.frcMetrics?.autoMove)),
              autoBlocksAvg: Math.round(avg((m) => m.frcMetrics?.autoBlocks ?? 0) * 10) / 10,
              teleBlocksAvg:
                Math.round(
                  avg((m) => (m.frcMetrics?.teleBlocks ?? 0) + (m.frcMetrics?.teleBlocksDouble ?? 0)) * 10
                ) / 10,
              autoDiscsAvg:
                Math.round(
                  avg((m) => (m.frcMetrics?.autoDiscsLvl1 ?? 0) + (m.frcMetrics?.autoDiscsLvl2 ?? 0)) * 10
                ) / 10,
              teleDiscsAvg:
                Math.round(
                  avg((m) => (m.frcMetrics?.teleDiscsLvl1 ?? 0) + (m.frcMetrics?.teleDiscsLvl2 ?? 0)) * 10
                ) / 10,
              doublePointsPct: pct((m) => Boolean(m.frcMetrics?.doublePointsTriggered)),
              crossMidfieldPct: pct((m) => Boolean(m.frcMetrics?.crossMidfield)),
              autoNvl1Pct: pct((m) => Boolean(m.frcMetrics?.autoNvl1)),
              glotonPct: pct((m) => Boolean(m.frcMetrics?.gloton)),
              shooterPct: pct((m) => Boolean(m.frcMetrics?.shooter)),
              endgameNvl3Pct: pct((m) => m.frcMetrics?.endgameLevel === 'NVL3'),
              endgameNvl2Pct: pct(
                (m) => (m.frcMetrics?.throneLevel ?? m.frcMetrics?.endgameLevel) === 'LVL2'
              ),
              endgameNvl1Pct: pct(
                (m) => (m.frcMetrics?.throneLevel ?? m.frcMetrics?.endgameLevel) === 'LVL1'
              ),
              endgameNonePct: pct(
                (m) => (m.frcMetrics?.throneLevel ?? m.frcMetrics?.endgameLevel ?? 'NONE') === 'NONE'
              ),
              endgameAvgPts:
                Math.round(
                  avg((m) => {
                    const lvl = m.frcMetrics?.throneLevel ?? m.frcMetrics?.endgameLevel;
                    const coop = Boolean(m.frcMetrics?.throneCoopClimb);
                    if (lvl === 'LVL2') return coop ? 100 : 50;
                    if (lvl === 'LVL1') return coop ? 50 : 20;
                    if (lvl === 'NVL3') return 30;
                    if (lvl === 'NVL2') return 20;
                    if (lvl === 'NVL1') return 10;
                    return 0;
                  }) * 10
                ) / 10,
              humanFuelAvg: Math.round(avg((m) => m.frcMetrics?.humanFuel ?? 0) * 10) / 10,
            },
          }
        : {}),
    };
  };

  // Build authoritative set of teams that actually participated in this event
  // so no-shows (registered but never scheduled/played) and stray DB/pit entries are excluded.
  const officialParticipants = new Set<number>();
  for (const m of toaData.matches) {
    if (m.red1 > 0) officialParticipants.add(m.red1);
    if (m.red2 > 0) officialParticipants.add(m.red2);
    if (m.blue1 > 0) officialParticipants.add(m.blue1);
    if (m.blue2 > 0) officialParticipants.add(m.blue2);
  }
  for (const m of ftcScoutData.matches) {
    for (const t of m.teams) {
      if (t.teamNumber > 0) officialParticipants.add(t.teamNumber);
    }
  }
  for (const [teamNum, r] of toaData.rankings.entries()) {
    if (teamNum > 0 && r.played > 0) officialParticipants.add(teamNum);
  }
  for (const [teamNum, fs] of ftcScoutData.teams.entries()) {
    if (teamNum > 0 && (fs.qualMatchesPlayed > 0 || (fs.rank !== null && fs.rank > 0))) {
      officialParticipants.add(teamNum);
    }
  }

  const officialRoster = new Set<number>();
  for (const [teamNum] of toaData.teams.entries()) {
    if (teamNum > 0) officialRoster.add(teamNum);
  }
  for (const [teamNum] of ftcScoutData.teams.entries()) {
    if (teamNum > 0) officialRoster.add(teamNum);
  }

  const isAllowedTeam = (teamNum: number): boolean => {
    if (teamNum <= 0) return false;
    if (officialParticipants.size > 0) return officialParticipants.has(teamNum);
    if (officialRoster.size > 0) return officialRoster.has(teamNum);
    return true;
  };

  const seenTeams = new Set<number>();
  const teams: TeamAnalytics[] = [];

  for (const [teamNum] of matchesByTeam.entries()) {
    if (isAllowedTeam(teamNum) && !seenTeams.has(teamNum)) {
      seenTeams.add(teamNum);
      teams.push(buildTeamAnalytics(teamNum, teams.length + 1));
    }
  }

  for (const [teamNum] of pitByTeam.entries()) {
    if (isAllowedTeam(teamNum) && !seenTeams.has(teamNum)) {
      seenTeams.add(teamNum);
      teams.push(buildTeamAnalytics(teamNum, teams.length + 1));
    }
  }

  for (const [teamNum] of timestoneTeamMap.entries()) {
    if (isAllowedTeam(teamNum) && !seenTeams.has(teamNum)) {
      seenTeams.add(teamNum);
      teams.push(buildTeamAnalytics(teamNum, teams.length + 1));
    }
  }

  for (const [teamNum] of toaData.teams.entries()) {
    if (isAllowedTeam(teamNum) && !seenTeams.has(teamNum)) {
      seenTeams.add(teamNum);
      teams.push(buildTeamAnalytics(teamNum, teams.length + 1));
    }
  }

  for (const [teamNum] of ftcScoutData.teams.entries()) {
    if (isAllowedTeam(teamNum) && !seenTeams.has(teamNum)) {
      seenTeams.add(teamNum);
      teams.push(buildTeamAnalytics(teamNum, teams.length + 1));
    }
  }

  const effectiveStrength = (t: TeamAnalytics) =>
    t.matchesPlayed > 0
      ? t.epaNetAvg
      : t.bopr?.bopr ?? t.ftcScout?.npOpr ?? t.toa?.toaNpOpr ?? t.timestone?.epa ?? 0;

  teams.sort((a, b) => {
    if (a.matchesPlayed > 0 && b.matchesPlayed === 0) return -1;
    if (a.matchesPlayed === 0 && b.matchesPlayed > 0) return 1;
    const diff = effectiveStrength(b) - effectiveStrength(a);
    if (Math.abs(diff) > 0.01) return diff;
    const bDiff = (b.bopr?.bopr ?? -999) - (a.bopr?.bopr ?? -999);
    if (Math.abs(bDiff) > 0.01) return bDiff;
    return a.rank - b.rank;
  });
  teams.forEach((t, idx) => {
    t.rank = idx + 1;
  });

  // Compute Schedule Luck / Strength of Schedule (SOS) across qual matches
  const strengthMap = new Map<number, number>(
    teams.map((t) => [t.team, t.bopr?.bopr ?? t.ftcScout?.npOpr ?? t.timestone?.epa ?? t.epaNetAvg])
  );

  const qualAlliances: Array<{ red: number[]; blue: number[] }> = [];
  const ftcScoutQuals = ftcScoutData.matches.filter((m) =>
    m.tournamentLevel.toUpperCase().includes('QUAL')
  );
  if (ftcScoutQuals.length > 0) {
    for (const m of ftcScoutQuals) {
      const red = m.teams.filter((tm) => tm.alliance === 'Red').map((tm) => tm.teamNumber);
      const blue = m.teams.filter((tm) => tm.alliance === 'Blue').map((tm) => tm.teamNumber);
      if (red.length >= 2 && blue.length >= 2) qualAlliances.push({ red, blue });
    }
  } else if (timestone.matches.length > 0) {
    for (const m of timestone.matches) {
      if (m.nivel.toUpperCase() === 'QUALS' && m.red1 > 0 && m.red2 > 0 && m.blue1 > 0 && m.blue2 > 0) {
        qualAlliances.push({ red: [m.red1, m.red2], blue: [m.blue1, m.blue2] });
      }
    }
  } else if (toaQuals.length > 0) {
    for (const m of toaQuals) {
      if (m.red1 > 0 && m.red2 > 0 && m.blue1 > 0 && m.blue2 > 0) {
        qualAlliances.push({ red: [m.red1, m.red2], blue: [m.blue1, m.blue2] });
      }
    }
  }

  if (qualAlliances.length > 0) {
    const oppBucket = new Map<number, number[]>();
    const allyBucket = new Map<number, number[]>();
    const pushVal = (map: Map<number, number[]>, k: number, val: number) => {
      const arr = map.get(k) || [];
      arr.push(val);
      map.set(k, arr);
    };
    for (const qa of qualAlliances) {
      const redAvg = qa.red.reduce((s, id) => s + (strengthMap.get(id) ?? 0), 0) / qa.red.length;
      const blueAvg = qa.blue.reduce((s, id) => s + (strengthMap.get(id) ?? 0), 0) / qa.blue.length;
      for (const tid of qa.red) {
        const partners = qa.red.filter((x) => x !== tid);
        if (partners.length > 0) {
          pushVal(allyBucket, tid, partners.reduce((s, x) => s + (strengthMap.get(x) ?? 0), 0) / partners.length);
        }
        pushVal(oppBucket, tid, blueAvg);
      }
      for (const tid of qa.blue) {
        const partners = qa.blue.filter((x) => x !== tid);
        if (partners.length > 0) {
          pushVal(allyBucket, tid, partners.reduce((s, x) => s + (strengthMap.get(x) ?? 0), 0) / partners.length);
        }
        pushVal(oppBucket, tid, redAvg);
      }
    }

    for (const t of teams) {
      const opps = oppBucket.get(t.team);
      const allies = allyBucket.get(t.team);
      if (opps && opps.length > 0) {
        const oppAvg = round1(opps.reduce((s, v) => s + v, 0) / opps.length);
        const allyAvg =
          allies && allies.length > 0 ? round1(allies.reduce((s, v) => s + v, 0) / allies.length) : oppAvg;
        const luckDelta = round1(allyAvg - oppAvg);
        const label: ScheduleLuckMetrics['label'] =
          luckDelta >= 6 ? 'Fácil' : luckDelta <= -6 ? 'Duro' : 'Neutral';
        t.scheduleLuck = { sos: oppAvg, oppAvg, allyAvg, luckDelta, label };
      }
    }
  }

  // Compute event percentiles (0-100) for FTSee-style pills
  const calcPercentile = (val: number, sortedAsc: number[]): number => {
    if (sortedAsc.length <= 1) return 100;
    let below = 0;
    for (const x of sortedAsc) {
      if (x < val) below += 1;
    }
    return Math.round((below / (sortedAsc.length - 1)) * 100);
  };

  const epaArr = teams.map((t) => effectiveStrength(t)).sort((a, b) => a - b);
  const oprArr = teams
    .map((t) => t.bopr?.bopr ?? t.ftcScout?.npOpr ?? t.toa?.toaNpOpr ?? t.timestone?.opr ?? 0)
    .sort((a, b) => a - b);
  const autoArr = teams
    .map((t) => (t.matchesPlayed > 0 ? t.autoAvg : t.bopr?.autoBopr ?? t.ftcScout?.autoOpr ?? t.timestone?.autoEst ?? 0))
    .sort((a, b) => a - b);
  const teleArr = teams
    .map((t) => (t.matchesPlayed > 0 ? t.teleAvg : t.bopr?.teleBopr ?? t.ftcScout?.teleOpr ?? t.timestone?.teleEst ?? 0))
    .sort((a, b) => a - b);
  const relArr = teams
    .map((t) => (t.matchesPlayed > 0 ? t.reliabilityPct : t.timestone?.reliabilityPct ?? 0))
    .sort((a, b) => a - b);

  for (const t of teams) {
    const pcts: EventPercentiles = {
      epa: calcPercentile(effectiveStrength(t), epaArr),
      npOpr: calcPercentile(t.bopr?.bopr ?? t.ftcScout?.npOpr ?? t.toa?.toaNpOpr ?? t.timestone?.opr ?? 0, oprArr),
      auto: calcPercentile(
        t.matchesPlayed > 0 ? t.autoAvg : t.bopr?.autoBopr ?? t.ftcScout?.autoOpr ?? t.timestone?.autoEst ?? 0,
        autoArr
      ),
      tele: calcPercentile(
        t.matchesPlayed > 0 ? t.teleAvg : t.bopr?.teleBopr ?? t.ftcScout?.teleOpr ?? t.timestone?.teleEst ?? 0,
        teleArr
      ),
      reliability: calcPercentile(
        t.matchesPlayed > 0 ? t.reliabilityPct : t.timestone?.reliabilityPct ?? 0,
        relArr
      ),
    };
    t.percentiles = pcts;
  }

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

  return {
    success: true,
    program,
    eventCode: resolvedEvent,
    season,
    partial: isPartial,
    timingMs: {
      total: Date.now() - startTotal,
      db: dbDuration,
      toa: toaDuration,
      ftcScout: ftcScoutDuration,
    },
    scoutingSheet: resolvedEvent ? `neon:${resolvedEvent}` : 'neon:general',
    updatedAt: new Date().toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    matchesCount: matches.length,
    teamsCount: teams.length,
    pitCount: pitByTeam.size,
    teams,
    matches,
    timestone,
    toa: toaSummary,
    ftcScout: {
      available: ftcScoutData.available,
      eventName: ftcScoutData.eventName,
      regionCode: ftcScoutData.regionCode,
      season: ftcScoutData.season,
      teamsCount: ftcScoutData.teams.size,
      matchesCount: ftcScoutData.matches.length,
    },
    scheduleMatches: ftcScoutData.matches,
    picklist: picklistEntries,
  };
}

export const getCachedFastAnalyticsPayload = unstable_cache(
  async (eventCode: string, season = 2026, program: ProgramType = 'FTC'): Promise<AnalyticsPayload> => {
    return buildAnalyticsPayload({
      requestedEvent: eventCode,
      program,
      season,
      mode: 'fast',
      force: false,
    });
  },
  ['analytics-fast-ssr-v2'],
  { revalidate: 30 }
);
