import { unstable_cache } from 'next/cache';
import { readFtcScoutCacheFromDb, saveFtcScoutCacheToDb } from '@/lib/db';
import {
  EVENT_ANALYTICS_QUERY,
  FTCSCOUT_GRAPHQL_URL,
  parseRawFtcScoutEvent,
  type SerializableFtcScoutBundle,
} from '@/lib/ftcscoutShared';
import type { FtcScoutTeamStats, ScheduleMatch } from '@/lib/types';

const CACHE_TTL_MS = 60_000;
const SERVER_FTCSCOUT_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  'User-Agent': 'Naunarok-Beyonder/1.0',
};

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
const inFlightFetches = new Map<string, Promise<FtcScoutEventBundle>>();

function hydrateBundle(raw: SerializableFtcScoutBundle): FtcScoutEventBundle {
  return {
    available: raw.available,
    eventCode: raw.eventCode,
    eventName: raw.eventName,
    regionCode: raw.regionCode,
    season: raw.season,
    teams: new Map<number, FtcScoutTeamStats>(raw.teamEntries),
    matches: raw.matches,
  };
}

async function readFallbackBundleFromDb(
  cleanCode: string,
  season: number,
  empty: SerializableFtcScoutBundle
): Promise<SerializableFtcScoutBundle> {
  try {
    const cached = await readFtcScoutCacheFromDb(cleanCode, season);
    if (cached && cached.available && Array.isArray(cached.teamEntries) && Array.isArray(cached.matches)) {
      return cached as SerializableFtcScoutBundle;
    }
  } catch {
    // ignore cache read failures
  }
  return empty;
}

async function fetchFtcScoutRaw(
  cleanCode: string,
  season: number
): Promise<SerializableFtcScoutBundle> {
  const empty: SerializableFtcScoutBundle = {
    available: false,
    eventCode: cleanCode,
    eventName: null,
    regionCode: null,
    season,
    teamEntries: [],
    matches: [],
  };

  try {
    const res = await fetch(FTCSCOUT_GRAPHQL_URL, {
      method: 'POST',
      headers: SERVER_FTCSCOUT_HEADERS,
      body: JSON.stringify({
        query: EVENT_ANALYTICS_QUERY,
        variables: { season, code: cleanCode },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return readFallbackBundleFromDb(cleanCode, season, empty);
    }

    const json = await res.json();
    const ev = json?.data?.eventByCode;
    if (!ev) {
      return readFallbackBundleFromDb(cleanCode, season, empty);
    }

    const parsed = parseRawFtcScoutEvent(ev, cleanCode, season);
    saveFtcScoutCacheToDb(cleanCode, season, parsed).catch(() => {});
    return parsed;
  } catch {
    return readFallbackBundleFromDb(cleanCode, season, empty);
  }
}

const getCachedFtcScoutRaw = unstable_cache(
  async (cleanCode: string, season: number) => fetchFtcScoutRaw(cleanCode, season),
  ['ftcscout-event-v2'],
  { revalidate: 45 }
);

export function getCachedFtcScoutEventData(
  eventCode: string,
  season = 2026
): FtcScoutEventBundle | null {
  const cleanCode = eventCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) return null;
  const cached = cache.get(`${season}:${cleanCode}`);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  return null;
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

  if (!force) {
    const existingFlight = inFlightFetches.get(cacheKey);
    if (existingFlight) return existingFlight;
  }

  const run = (async (): Promise<FtcScoutEventBundle> => {
    try {
      const raw = force
        ? await fetchFtcScoutRaw(cleanCode, season)
        : await getCachedFtcScoutRaw(cleanCode, season);
      const bundle = hydrateBundle(raw);
      if (bundle.available) {
        cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: bundle });
      }
      return bundle;
    } finally {
      inFlightFetches.delete(cacheKey);
    }
  })();

  if (!force) {
    inFlightFetches.set(cacheKey, run);
  }
  return run;
}
