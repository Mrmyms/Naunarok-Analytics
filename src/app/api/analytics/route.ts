import { NextResponse } from 'next/server';
import { buildAnalyticsPayload } from '@/lib/analyticsService';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedEvent = searchParams.get('event')?.trim() || undefined;
    const program = (searchParams.get('program') || 'FTC').trim().toUpperCase() === 'FRC' ? 'FRC' : 'FTC';
    const seasonParam = parseInt(searchParams.get('season') || '2026', 10);
    const season = Number.isFinite(seasonParam) && seasonParam >= 2020 ? seasonParam : 2026;
    const force = searchParams.get('force') === '1';
    const mode = searchParams.get('mode') === 'fast' ? 'fast' : 'full';

    const payload = await buildAnalyticsPayload({
      requestedEvent,
      program,
      season,
      force,
      mode,
    });

    const t = payload.timingMs;
    const serverTiming = t
      ? `total;dur=${t.total}, db;dur=${t.db}, toa;dur=${t.toa}, ftcscout;dur=${t.ftcScout}`
      : 'total;dur=0';

    const cacheControl =
      force || mode === 'fast'
        ? 'no-store'
        : 'public, s-maxage=30, stale-while-revalidate=300';

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': cacheControl,
        'Server-Timing': serverTiming,
      },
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
