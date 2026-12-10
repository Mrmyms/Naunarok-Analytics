import { NextResponse } from 'next/server';
import { readFtcScoutCacheFromDb, saveFtcScoutCacheToDb } from '@/lib/db';
import {
  parseRawFtcScoutEvent,
  queryFTCScoutGraphQL,
  searchFtcScoutEventsDirect,
} from '@/lib/ftcscoutShared';
import { fetchToaEventData } from '@/lib/toa';

const SERVER_HEADERS = {
  'User-Agent': 'Naunarok-Beyonder/1.0',
};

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

async function queryFTCScout(query: string, variables: Record<string, unknown>) {
  return queryFTCScoutGraphQL(query, variables, SERVER_HEADERS);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') || 'matches';
    const season = parseInt(searchParams.get('season') || '2026', 10);

    if (action === 'search') {
      const q = (searchParams.get('q') || '').trim();
      const region = (searchParams.get('region') || '').trim();
      const events = await searchFtcScoutEventsDirect({
        season,
        q,
        region,
        extraHeaders: SERVER_HEADERS,
      });

      return NextResponse.json(
        { success: true, events },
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
      const cached = await readFtcScoutCacheFromDb(code, season).catch(() => null);
      if (cached && cached.available) {
        return NextResponse.json({
          success: true,
          source: 'ftcscout-cache',
          event: {
            code: cached.eventCode || code,
            name: cached.eventName || code,
            season: cached.season || season,
            timezone: null,
            hasMatches: Array.isArray(cached.matches) && cached.matches.length > 0,
          },
          teams: (Array.isArray(cached.teamEntries) ? cached.teamEntries : []).map(
            ([teamNumber, st]: [number, any]) => ({
              teamNumber,
              name: String(st?.teamName || `Equipo ${teamNumber}`).trim(),
            })
          ),
          matches: cached.matches || [],
        });
      }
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

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const code = String(body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const season = Number(body?.season) >= 2020 ? Math.round(Number(body.season)) : 2026;
    const rawEvent = body?.rawEvent;

    if (!code || !rawEvent || typeof rawEvent !== 'object') {
      return NextResponse.json({ success: false, error: 'Datos de evento inválidos' }, { status: 400 });
    }

    const parsed = parseRawFtcScoutEvent(rawEvent, code, season);
    await saveFtcScoutCacheToDb(code, season, parsed);

    return NextResponse.json({
      success: true,
      eventCode: parsed.eventCode,
      teamsCount: parsed.teamEntries.length,
      matchesCount: parsed.matches.length,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Error guardando caché de FTCScout' },
      { status: 500 }
    );
  }
}
