import type { FtcScoutTeamStats, ScheduleAllianceScores, ScheduleMatch } from '@/lib/types';

export const FTCSCOUT_GRAPHQL_URL = 'https://api.ftcscout.org/graphql';

export interface SerializableFtcScoutBundle {
  available: boolean;
  eventCode: string;
  eventName: string | null;
  regionCode: string | null;
  season: number;
  teamEntries: Array<[number, FtcScoutTeamStats]>;
  matches: ScheduleMatch[];
}

export interface FtcScoutEventSearchItem {
  code: string;
  name: string;
  regionCode: string;
  start: string;
  hasMatches?: boolean;
}

export const SEARCH_EVENTS_QUERY = `
  query SearchEvents($season: Int!, $searchText: String, $region: RegionOption, $limit: Int) {
    eventsSearch(season: $season, searchText: $searchText, region: $region, limit: $limit) {
      code
      name
      regionCode
      start
      hasMatches
    }
  }
`;

export const EVENT_SUMMARY_BY_CODE_QUERY = `
  query EventSummary($season: Int!, $code: String!) {
    eventByCode(season: $season, code: $code) {
      code
      name
      regionCode
      start
      hasMatches
    }
  }
`;

export const EVENT_ANALYTICS_QUERY = `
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

export function parseRawFtcScoutEvent(
  ev: Record<string, any>,
  cleanCode: string,
  season: number
): SerializableFtcScoutBundle {
  const teamEntries: Array<[number, FtcScoutTeamStats]> = [];
  for (const row of ev.teams || []) {
    const teamNum = Number(row?.teamNumber);
    if (!Number.isFinite(teamNum) || teamNum <= 0) continue;
    const st = row?.stats || {};
    const qs = row?.team?.quickStats || null;

    teamEntries.push([
      teamNum,
      {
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
      },
    ]);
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

  return {
    available: true,
    eventCode: String(ev.code || cleanCode),
    eventName: ev.name ? String(ev.name) : null,
    regionCode: ev.regionCode ? String(ev.regionCode) : null,
    season: Number(ev.season ?? season),
    teamEntries,
    matches,
  };
}

export async function queryFTCScoutGraphQL(
  query: string,
  variables: Record<string, unknown>,
  extraHeaders?: Record<string, string>
) {
  const res = await fetch(FTCSCOUT_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify({ query, variables }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} al consultar FTCScout`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message || 'Error en FTCScout');
  return json.data;
}

function normalizeSearchText(str: string): string {
  return str
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function dedupeSearchEvents(list: FtcScoutEventSearchItem[]): FtcScoutEventSearchItem[] {
  const seen = new Set<string>();
  const result: FtcScoutEventSearchItem[] = [];
  for (const ev of list) {
    if (!ev?.code || seen.has(ev.code)) continue;
    seen.add(ev.code);
    result.push(ev);
  }
  return result;
}

export async function searchFtcScoutEventsDirect(opts: {
  season: number;
  q?: string;
  region?: string;
  extraHeaders?: Record<string, string>;
}): Promise<FtcScoutEventSearchItem[]> {
  const { season, extraHeaders } = opts;
  const q = (opts.q || '').trim();
  const rawRegion = (opts.region || '').trim().toUpperCase();
  const region = rawRegion && rawRegion !== 'ALL' ? rawRegion : '';
  const looksLikeCode = /^[A-Za-z0-9_-]{3,16}$/.test(q);
  const qNorm = normalizeSearchText(q);

  const safeByCode = async (code: string): Promise<FtcScoutEventSearchItem | null> => {
    try {
      const data = await queryFTCScoutGraphQL(
        EVENT_SUMMARY_BY_CODE_QUERY,
        { season, code },
        extraHeaders
      );
      return data?.eventByCode || null;
    } catch {
      return null;
    }
  };

  if (region) {
    const [regionData, exactEvent] = await Promise.all([
      queryFTCScoutGraphQL(
        SEARCH_EVENTS_QUERY,
        { season, searchText: null, region, limit: 50 },
        extraHeaders
      ),
      looksLikeCode ? safeByCode(q.toUpperCase()) : Promise.resolve(null),
    ]);

    const regionEvents: FtcScoutEventSearchItem[] = (regionData?.eventsSearch || [])
      .slice()
      .sort((a: FtcScoutEventSearchItem, b: FtcScoutEventSearchItem) =>
        String(a.start || '').localeCompare(String(b.start || ''))
      );

    const filtered = qNorm
      ? regionEvents.filter((ev) =>
          normalizeSearchText(`${ev.code} ${ev.name} ${ev.regionCode}`).includes(qNorm)
        )
      : regionEvents;

    return dedupeSearchEvents([...(exactEvent ? [exactEvent] : []), ...filtered]);
  }

  const [globalData, exactEvent, mxData] = await Promise.all([
    queryFTCScoutGraphQL(
      SEARCH_EVENTS_QUERY,
      { season, searchText: q || null, region: null, limit: 20 },
      extraHeaders
    ),
    looksLikeCode ? safeByCode(q.toUpperCase()) : Promise.resolve(null),
    qNorm === 'mexico'
      ? queryFTCScoutGraphQL(
          SEARCH_EVENTS_QUERY,
          { season, searchText: null, region: 'MX', limit: 50 },
          extraHeaders
        )
      : Promise.resolve(null),
  ]);

  return dedupeSearchEvents([
    ...(exactEvent ? [exactEvent] : []),
    ...(mxData?.eventsSearch || []),
    ...(globalData?.eventsSearch || []),
  ]);
}
