import type { FtcScoutTeamStats, ScheduleAllianceScores, ScheduleMatch } from '@/lib/types';

const FTCSCOUT_GRAPHQL_URL = 'https://api.ftcscout.org/graphql';
const CACHE_TTL_MS = 60_000;

export interface FtcScoutEventBundle {
  available: boolean;
  eventCode: string;
  eventName: string | null;
  regionCode: string | null;
  season: number;
  teams: Map<number, FtcScoutTeamStats>;
  matches: ScheduleMatch[];
}

const cache = new Map<string, { expiresAt: number; data: FtcScoutEventBundle }>();

const EVENT_ANALYTICS_QUERY = `
  query EventAnalytics($season: Int!, $code: String!) {
    eventByCode(season: $season, code: $code) {
      code
      name
      season
      regionCode
      hasMatches
      teams {
        teamNumber
        team {
          name
          quickStats(season: $season) {
            count
            tot { value rank }
            auto { value rank }
            dc { value rank }
            eg { value rank }
          }
        }
        stats {
          ... on TeamEventStats2026 {
            rank
            rp
            tb1
            wins
            losses
            ties
            dqs
            qualMatchesPlayed
            tot { totalPointsNp totalPoints autoPoints dcPoints }
            avg { totalPointsNp autoPoints dcPoints }
            min { totalPointsNp }
            max { totalPointsNp }
            dev { totalPointsNp }
            opr { totalPointsNp totalPoints autoPoints dcPoints }
          }
          ... on TeamEventStats2025 {
            rank
            rp
            tb1
            wins
            losses
            ties
            dqs
            qualMatchesPlayed
            tot { totalPointsNp totalPoints autoPoints dcPoints }
            avg { totalPointsNp autoPoints dcPoints }
            min { totalPointsNp }
            max { totalPointsNp }
            dev { totalPointsNp }
            opr { totalPointsNp totalPoints autoPoints dcPoints }
          }
        }
      }
      matches {
        id
        matchNum
        series
        tournamentLevel
        hasBeenPlayed
        scheduledStartTime
        actualStartTime
        description
        teams {
          teamNumber
          alliance
          station
          surrogate
        }
        scores {
          ... on MatchScores2026 {
            red {
              totalPoints
              totalPointsNp
              autoPoints
              dcPoints
              autoLeavePoints
              autoParkPoints
              autoHivePoints
              dcHivePoints
              dcFlowerPoints
              dcGardenPoints
              dcParkPoints
              tips
              swarmRp
              pollinator1Rp
              pollinator2Rp
              penaltyPointsCommitted
              penaltyPointsByOpp
            }
            blue {
              totalPoints
              totalPointsNp
              autoPoints
              dcPoints
              autoLeavePoints
              autoParkPoints
              autoHivePoints
              dcHivePoints
              dcFlowerPoints
              dcGardenPoints
              dcParkPoints
              tips
              swarmRp
              pollinator1Rp
              pollinator2Rp
              penaltyPointsCommitted
              penaltyPointsByOpp
            }
          }
          ... on MatchScores2025 {
            red {
              totalPoints
              totalPointsNp
              autoPoints
              dcPoints
              autoLeavePoints
              dcBasePoints
              penaltyPointsCommitted
              penaltyPointsByOpp
            }
            blue {
              totalPoints
              totalPointsNp
              autoPoints
              dcPoints
              autoLeavePoints
              dcBasePoints
              penaltyPointsCommitted
              penaltyPointsByOpp
            }
          }
        }
      }
    }
  }
`;

function optNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v * 100) / 100;
  return null;
}

function mapAllianceScores(raw: Record<string, any> | null | undefined): ScheduleAllianceScores | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    totalPoints: optNum(raw.totalPoints),
    totalPointsNp: optNum(raw.totalPointsNp),
    autoPoints: optNum(raw.autoPoints),
    dcPoints: optNum(raw.dcPoints),
    autoLeavePoints: optNum(raw.autoLeavePoints),
    autoParkPoints: optNum(raw.autoParkPoints),
    autoHivePoints: optNum(raw.autoHivePoints),
    dcHivePoints: optNum(raw.dcHivePoints),
    dcFlowerPoints: optNum(raw.dcFlowerPoints),
    dcGardenPoints: optNum(raw.dcGardenPoints ?? raw.dcBasePoints),
    dcParkPoints: optNum(raw.dcParkPoints),
    tips: optNum(raw.tips),
    swarmRp: typeof raw.swarmRp === 'boolean' ? raw.swarmRp : null,
    pollinator1Rp: typeof raw.pollinator1Rp === 'boolean' ? raw.pollinator1Rp : null,
    pollinator2Rp: typeof raw.pollinator2Rp === 'boolean' ? raw.pollinator2Rp : null,
    penaltyPointsCommitted: optNum(raw.penaltyPointsCommitted),
    penaltyPointsByOpp: optNum(raw.penaltyPointsByOpp),
  };
}

export async function fetchFtcScoutEventData(
  eventCode: string,
  season = 2026,
  force = false
): Promise<FtcScoutEventBundle> {
  const cleanCode = eventCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const empty: FtcScoutEventBundle = {
    available: false,
    eventCode: cleanCode,
    eventName: null,
    regionCode: null,
    season,
    teams: new Map(),
    matches: [],
  };

  if (!cleanCode) return empty;

  const cacheKey = `${season}:${cleanCode}`;
  const cached = cache.get(cacheKey);
  if (!force && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(FTCSCOUT_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: EVENT_ANALYTICS_QUERY,
        variables: { season, code: cleanCode },
      }),
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return empty;
    const json = await res.json();
    const ev = json?.data?.eventByCode;
    if (!ev) return empty;

    const teams = new Map<number, FtcScoutTeamStats>();
    for (const row of ev.teams || []) {
      const teamNum = Number(row?.teamNumber);
      if (!Number.isFinite(teamNum) || teamNum <= 0) continue;
      const st = row?.stats || {};
      const qs = row?.team?.quickStats || null;

      teams.set(teamNum, {
        teamName: String(row?.team?.name || '').trim(),
        rank: typeof st.rank === 'number' ? st.rank : null,
        rp: optNum(st.rp),
        tb1: optNum(st.tb1),
        wins: Number(st.wins ?? 0) || 0,
        losses: Number(st.losses ?? 0) || 0,
        ties: Number(st.ties ?? 0) || 0,
        dqs: Number(st.dqs ?? 0) || 0,
        qualMatchesPlayed: Number(st.qualMatchesPlayed ?? 0) || 0,
        npOpr: optNum(st?.opr?.totalPointsNp),
        totalOpr: optNum(st?.opr?.totalPoints),
        autoOpr: optNum(st?.opr?.autoPoints),
        teleOpr: optNum(st?.opr?.dcPoints),
        avgNp: optNum(st?.avg?.totalPointsNp),
        minNp: optNum(st?.min?.totalPointsNp),
        maxNp: optNum(st?.max?.totalPointsNp),
        devNp: optNum(st?.dev?.totalPointsNp),
        quickStats: qs
          ? {
              totVal: optNum(qs?.tot?.value),
              totRank: typeof qs?.tot?.rank === 'number' ? qs.tot.rank : null,
              autoVal: optNum(qs?.auto?.value),
              autoRank: typeof qs?.auto?.rank === 'number' ? qs.auto.rank : null,
              dcVal: optNum(qs?.dc?.value),
              dcRank: typeof qs?.dc?.rank === 'number' ? qs.dc.rank : null,
              egVal: optNum(qs?.eg?.value),
              egRank: typeof qs?.eg?.rank === 'number' ? qs.eg.rank : null,
              count: typeof qs?.count === 'number' ? qs.count : null,
            }
          : undefined,
      });
    }

    const matches: ScheduleMatch[] = (ev.matches || []).map((m: Record<string, any>) => ({
      id: Number(m.id ?? 0),
      matchNum: Number(m.matchNum ?? 0),
      series: typeof m.series === 'number' ? m.series : undefined,
      tournamentLevel: String(m.tournamentLevel || 'Quals'),
      hasBeenPlayed: Boolean(m.hasBeenPlayed),
      scheduledStartTime: m.scheduledStartTime ?? null,
      actualStartTime: m.actualStartTime ?? null,
      description: m.description ?? null,
      teams: Array.isArray(m.teams)
        ? m.teams.map((tm: Record<string, any>) => ({
            teamNumber: Number(tm.teamNumber ?? 0),
            alliance: tm.alliance === 'Red' ? 'Red' : 'Blue',
            station: String(tm.station ?? ''),
            surrogate: Boolean(tm.surrogate),
          }))
        : [],
      scores: m.scores
        ? {
            red: mapAllianceScores(m.scores.red),
            blue: mapAllianceScores(m.scores.blue),
          }
        : null,
    }));

    const bundle: FtcScoutEventBundle = {
      available: true,
      eventCode: String(ev.code || cleanCode),
      eventName: ev.name ? String(ev.name) : null,
      regionCode: ev.regionCode ? String(ev.regionCode) : null,
      season: Number(ev.season ?? season),
      teams,
      matches,
    };

    cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: bundle });
    return bundle;
  } catch {
    return empty;
  }
}
