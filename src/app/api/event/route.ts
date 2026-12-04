import { NextResponse } from 'next/server';
import { fetchToaEventData } from '@/lib/toa';

const FTCSCOUT_GRAPHQL_URL = 'https://api.ftcscout.org/graphql';

type FTCScoutEventSummary = {
  code: string;
  name: string;
  regionCode: string;
  start: string;
  hasMatches: boolean;
};

const SEARCH_EVENTS_QUERY = `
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

const EVENT_SUMMARY_BY_CODE_QUERY = `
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

const EVENT_BY_CODE_QUERY = `
  query EventMatches($season: Int!, $code: String!) {
    eventByCode(season: $season, code: $code) {
      code
      name
      season
      regionCode
      start
      timezone
      hasMatches
      teams {
        teamNumber
        team {
          name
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
            }
            blue {
              totalPoints
              totalPointsNp
            }
          }
          ... on MatchScores2025 {
            red {
              totalPoints
              totalPointsNp
            }
            blue {
              totalPoints
              totalPointsNp
            }
          }
        }
      }
    }
  }
`;

function normalizeText(str: string): string {
  return str
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

async function queryFTCScout(query: string, variables: Record<string, unknown>) {
  const res = await fetch(FTCSCOUT_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} al consultar FTCScout`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message || 'Error en FTCScout');
  return json.data;
}

async function safeEventSummaryByCode(
  season: number,
  code: string
): Promise<FTCScoutEventSummary | null> {
  try {
    const data = await queryFTCScout(EVENT_SUMMARY_BY_CODE_QUERY, { season, code });
    return data?.eventByCode || null;
  } catch {
    return null;
  }
}

function dedupeEvents(list: FTCScoutEventSummary[]): FTCScoutEventSummary[] {
  const seen = new Set<string>();
  const result: FTCScoutEventSummary[] = [];
  for (const ev of list) {
    if (!ev?.code || seen.has(ev.code)) continue;
    seen.add(ev.code);
    result.push(ev);
  }
  return result;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') || 'matches';
    const season = parseInt(searchParams.get('season') || '2026', 10);

    if (action === 'search') {
      const q = (searchParams.get('q') || '').trim();
      const rawRegion = (searchParams.get('region') || '').trim().toUpperCase();
      const region = rawRegion && rawRegion !== 'ALL' ? rawRegion : '';
      const looksLikeCode = /^[A-Za-z0-9_-]{3,16}$/.test(q);
      const qNorm = normalizeText(q);

      if (region) {
        const [regionData, exactEvent] = await Promise.all([
          queryFTCScout(SEARCH_EVENTS_QUERY, {
            season,
            searchText: null,
            region,
            limit: 50,
          }),
          looksLikeCode ? safeEventSummaryByCode(season, q.toUpperCase()) : Promise.resolve(null),
        ]);

        const regionEvents: FTCScoutEventSummary[] = (regionData?.eventsSearch || [])
          .slice()
          .sort((a: FTCScoutEventSummary, b: FTCScoutEventSummary) =>
            String(a.start || '').localeCompare(String(b.start || ''))
          );

        const filtered = qNorm
          ? regionEvents.filter((ev) => {
              const haystack = normalizeText(`${ev.code} ${ev.name} ${ev.regionCode}`);
              return haystack.includes(qNorm);
            })
          : regionEvents;

        return NextResponse.json(
          {
            success: true,
            events: dedupeEvents([...(exactEvent ? [exactEvent] : []), ...filtered]),
          },
          {
            headers: {
              'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
            },
          }
        );
      }

      const [globalData, exactEvent, mxData] = await Promise.all([
        queryFTCScout(SEARCH_EVENTS_QUERY, {
          season,
          searchText: q || null,
          region: null,
          limit: 20,
        }),
        looksLikeCode ? safeEventSummaryByCode(season, q.toUpperCase()) : Promise.resolve(null),
        qNorm === 'mexico'
          ? queryFTCScout(SEARCH_EVENTS_QUERY, {
              season,
              searchText: null,
              region: 'MX',
              limit: 50,
            })
          : Promise.resolve(null),
      ]);

      return NextResponse.json(
        {
          success: true,
          events: dedupeEvents([
            ...(exactEvent ? [exactEvent] : []),
            ...(mxData?.eventsSearch || []),
            ...(globalData?.eventsSearch || []),
          ]),
        },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
          },
        }
      );
    }

    const code = (searchParams.get('code') || '').trim().toUpperCase();
    if (!code) {
      return NextResponse.json({ success: false, error: 'Falta parámetro code' }, { status: 400 });
    }

    let ftcScoutData: any = null;
    try {
      ftcScoutData = await queryFTCScout(EVENT_BY_CODE_QUERY, { season, code });
    } catch {
      ftcScoutData = null;
    }

    if (ftcScoutData?.eventByCode && (ftcScoutData.eventByCode.matches?.length || 0) > 0) {
      return NextResponse.json(
        {
          success: true,
          source: 'ftcscout',
          event: {
            code: ftcScoutData.eventByCode.code,
            name: ftcScoutData.eventByCode.name,
            season: ftcScoutData.eventByCode.season,
            timezone: ftcScoutData.eventByCode.timezone || null,
            hasMatches: Boolean(ftcScoutData.eventByCode.hasMatches),
          },
          teams: (ftcScoutData.eventByCode.teams || [])
            .map((t: any) => ({
              teamNumber: Number(t.teamNumber) || 0,
              name: String(t.team?.name || `Equipo ${t.teamNumber}`).trim(),
            }))
            .filter((t: any) => t.teamNumber > 0),
          matches: ftcScoutData.eventByCode.matches || [],
        },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
          },
        }
      );
    }

    const toaData = await fetchToaEventData(code, season);
    if (toaData.available && (toaData.matches.length > 0 || toaData.teams.size > 0)) {
      return NextResponse.json(
        {
          success: true,
          source: 'toa',
          event: {
            code,
            name: toaData.eventName || ftcScoutData?.eventByCode?.name || code,
            season,
            timezone: ftcScoutData?.eventByCode?.timezone || null,
            hasMatches: toaData.matches.length > 0,
          },
          teams: Array.from(toaData.teams.values()).sort((a, b) => a.teamNumber - b.teamNumber),
          matches: toaData.matches.map((m, idx) => ({
            id: idx + 1,
            matchNum: m.matchNum,
            tournamentLevel: m.level === 'QUALS' ? 'Quals' : 'Playoffs',
            hasBeenPlayed: m.played,
            scheduledStartTime: m.scheduledTime,
            actualStartTime: m.actualStartTime,
            description: m.matchName,
            teams: [
              ...(m.red1 > 0 ? [{ teamNumber: m.red1, alliance: 'Red', station: 'One' }] : []),
              ...(m.red2 > 0 ? [{ teamNumber: m.red2, alliance: 'Red', station: 'Two' }] : []),
              ...(m.blue1 > 0 ? [{ teamNumber: m.blue1, alliance: 'Blue', station: 'One' }] : []),
              ...(m.blue2 > 0 ? [{ teamNumber: m.blue2, alliance: 'Blue', station: 'Two' }] : []),
            ],
            scores: m.played
              ? {
                  red: { totalPoints: m.redScore, totalPointsNp: m.redNpScore },
                  blue: { totalPoints: m.blueScore, totalPointsNp: m.blueNpScore },
                }
              : null,
          })),
        },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
          },
        }
      );
    }

    if (!ftcScoutData?.eventByCode) {
      return NextResponse.json({ success: false, error: `Evento ${code} no encontrado` }, { status: 404 });
    }
    return NextResponse.json(
      {
        success: true,
        source: 'ftcscout',
        event: {
          code: ftcScoutData.eventByCode.code,
          name: ftcScoutData.eventByCode.name,
          season: ftcScoutData.eventByCode.season,
          timezone: ftcScoutData.eventByCode.timezone || null,
          hasMatches: Boolean(ftcScoutData.eventByCode.hasMatches),
        },
        teams: (ftcScoutData.eventByCode.teams || [])
          .map((t: any) => ({
            teamNumber: Number(t.teamNumber) || 0,
            name: String(t.team?.name || `Equipo ${t.teamNumber}`).trim(),
          }))
          .filter((t: any) => t.teamNumber > 0),
        matches: ftcScoutData.eventByCode.matches || [],
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Error FTCScout' }, { status: 500 });
  }
}
