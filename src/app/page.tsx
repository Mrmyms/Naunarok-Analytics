import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

const DEFAULT_EVENT_CODE = 'MXTLQ';

function sanitizeEvent(raw?: string | null): string {
  return (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

export default async function RootPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const cookieStore = await cookies();

  const rawEvent = Array.isArray(sp.event) ? sp.event[0] : sp.event;
  const rawTeam = Array.isArray(sp.team) ? sp.team[0] : sp.team;
  const rawSeason = Array.isArray(sp.season) ? sp.season[0] : sp.season;

  const urlEvent = sanitizeEvent(rawEvent);
  const cookieEvent = sanitizeEvent(cookieStore.get('beyonder_last_event')?.value);
  const targetEvent = urlEvent || cookieEvent || DEFAULT_EVENT_CODE;

  const parsedSeason = parseInt(
    String(rawSeason || cookieStore.get('beyonder_last_season')?.value || '2026'),
    10
  );
  const seasonQs =
    Number.isFinite(parsedSeason) && parsedSeason >= 2020 && parsedSeason !== 2026
      ? `?season=${parsedSeason}`
      : '';

  if (rawTeam && /^\d+$/.test(rawTeam.trim())) {
    redirect(`/e/${targetEvent}/team/${rawTeam.trim()}${seasonQs}`);
  }

  redirect(`/e/${targetEvent}${seasonQs}`);
}
