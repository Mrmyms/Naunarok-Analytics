import type { ToaTeamOfficial } from './types';

const TOA_BASE_URL = 'https://theorangealliance.org/api';
const EVENT_LIST_TTL_MS = 10 * 60 * 1000;
const EVENT_DATA_TTL_MS = 45 * 1000;

export interface ToaEventMatch {
  matchKey: string;
  matchName: string;
  level: 'QUALS' | 'PLAYOFFS';
  matchNum: number;
  series?: number;
  scheduledTime: string | null;
  actualStartTime: string | null;
  played: boolean;
  red1: number;
  red2: number;
  blue1: number;
  blue2: number;
  redScore: number | null;
  blueScore: number | null;
  redPenalty: number;
  bluePenalty: number;
  redNpScore: number | null;
  blueNpScore: number | null;
  redAuto: number | null;
  blueAuto: number | null;
  redTele: number | null;
  blueTele: number | null;
}

export interface ToaEventSummaryMeta {
  event_key: string;
  first_event_code?: string | null;
  event_name?: string | null;
  region_key?: string | null;
  country?: string | null;
  start_date?: string | null;
  city?: string | null;
}

export interface ToaEventData {
  available: boolean;
  reason?: string;
  eventKey: string | null;
  eventName: string | null;
  teams: Map<number, { teamNumber: number; name: string }>;
  rankings: Map<number, ToaTeamOfficial>;
  matches: ToaEventMatch[];
  updatedAt: string | null;
}

const eventListCache = new Map<string, { expiresAt: number; events: ToaEventSummaryMeta[] }>();
const eventDataCache = new Map<string, { expiresAt: number; data: ToaEventData }>();
const inFlightEventFetches = new Map<string, Promise<ToaEventData>>();

export function seasonYearToToaKey(seasonYear = 2026): string {
  const y = Math.floor(seasonYear);
  const start = y % 100;
  const end = (y + 1) % 100;
  return `${String(start).padStart(2, '0')}${String(end).padStart(2, '0')}`;
}

function emptyToaData(reason?: string): ToaEventData {
  return {
    available: false,
    reason,
    eventKey: null,
    eventName: null,
    teams: new Map(),
    rankings: new Map(),
    matches: [],
    updatedAt: null,
  };
}

async function toaGet<T>(
  path: string,
  apiKey: string,
  options?: { revalidate?: number; force?: boolean; timeoutMs?: number }
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 4500;
  const fetchInit: RequestInit & { next?: { revalidate: number } } = {
    headers: {
      'X-TOA-Key': apiKey,
      'X-Application-Origin': 'Naunarok-Beyonder',
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  };

  if (options?.force) {
    fetchInit.cache = 'no-store';
  } else {
    fetchInit.next = { revalidate: options?.revalidate ?? 45 };
  }

  const res = await fetch(`${TOA_BASE_URL}${path}`, fetchInit);

  if (!res.ok) {
    throw new Error(`TOA HTTP ${res.status} en ${path}`);
  }
  return (await res.json()) as T;
}

async function getSeasonEvents(seasonKey: string, apiKey: string): Promise<ToaEventSummaryMeta[]> {
  const now = Date.now();
  const cached = eventListCache.get(seasonKey);
  if (cached && cached.expiresAt > now) {
    return cached.events;
  }

  const raw = await toaGet<ToaEventSummaryMeta[]>(
    `/event?season_key=${encodeURIComponent(seasonKey)}`,
    apiKey,
    { revalidate: 3600, timeoutMs: 5000 }
  );
  const events = Array.isArray(raw) ? raw : [];
  eventListCache.set(seasonKey, { expiresAt: now + EVENT_LIST_TTL_MS, events });
  return events;
}

export async function resolveToaEventKey(
  eventCode: string,
  seasonKey = '2627',
  apiKey?: string
): Promise<{ eventKey: string; eventName: string | null } | null> {
  const clean = eventCode.trim().toUpperCase();
  if (!clean) return null;

  if (/^\d{4}-[A-Z0-9]+-[A-Z0-9]+$/.test(clean)) {
    return { eventKey: clean, eventName: null };
  }

  const key = (apiKey ?? process.env.TOA_API_KEY)?.trim();
  if (!key) return null;

  const events = await getSeasonEvents(seasonKey, key);
  const exactFirst = events.find((e) => (e.first_event_code || '').trim().toUpperCase() === clean);
  if (exactFirst) {
    return { eventKey: exactFirst.event_key, eventName: exactFirst.event_name || null };
  }

  const suffix = clean.replace(/^MX/, '');
  const mxMatch = events.find((e) => {
    const isMx = e.region_key === 'MEX' || e.country === 'Mexico';
    const ek = (e.event_key || '').toUpperCase();
    return ek.endsWith(`-${clean}`) || (isMx && suffix.length >= 2 && ek.endsWith(`-${suffix}`));
  });
  if (mxMatch) {
    return { eventKey: mxMatch.event_key, eventName: mxMatch.event_name || null };
  }

  return null;
}

function parseMatchNumber(matchName: string | undefined, matchKey: string | undefined): number {
  const nameStr = String(matchName || '');
  const qName = nameStr.match(/quals?\s*(\d+)/i);
  if (qName) return Number(qName[1]);
  const keyStr = String(matchKey || '');
  const qKey = keyStr.match(/-Q(\d+)-/i);
  if (qKey) return Number(qKey[1]);
  const anyNum = nameStr.match(/(\d+)\s*$/);
  if (anyNum) return Number(anyNum[1]);
  return 0;
}

function parseStations(participants: any[]): { red1: number; red2: number; blue1: number; blue2: number } {
  let red1 = 0;
  let red2 = 0;
  let blue1 = 0;
  let blue2 = 0;

  for (const p of participants || []) {
    const teamNum = Number(p.team?.team_number ?? p.team_key ?? 0) || 0;
    if (!teamNum) continue;
    const st = Number(p.station);
    const keySuffix = String(p.match_participant_key || '').toUpperCase();

    if (st === 11 || keySuffix.endsWith('-R1')) red1 = teamNum;
    else if (st === 12 || keySuffix.endsWith('-R2')) red2 = teamNum;
    else if (st === 21 || keySuffix.endsWith('-B1')) blue1 = teamNum;
    else if (st === 22 || keySuffix.endsWith('-B2')) blue2 = teamNum;
  }

  return { red1, red2, blue1, blue2 };
}

export function getCachedToaEventData(
  eventCode: string,
  seasonYear = 2026
): ToaEventData | null {
  const cleanCode = eventCode.trim().toUpperCase();
  if (!cleanCode) return null;
  const seasonKey = seasonYearToToaKey(seasonYear);
  const cached = eventDataCache.get(`${seasonKey}:${cleanCode}`);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  return null;
}

export async function fetchToaEventData(
  eventCode: string,
  seasonYear = 2026,
  force = false
): Promise<ToaEventData> {
  const apiKey = process.env.TOA_API_KEY?.trim();
  if (!apiKey) {
    return emptyToaData('TOA_API_KEY no configurada');
  }

  const cleanCode = eventCode.trim().toUpperCase();
  if (!cleanCode) {
    return emptyToaData('Código de evento vacío');
  }

  const seasonKey = seasonYearToToaKey(seasonYear);
  const cacheKey = `${seasonKey}:${cleanCode}`;
  const now = Date.now();
  const cached = eventDataCache.get(cacheKey);
  if (!force && cached && cached.expiresAt > now) {
    return cached.data;
  }

  if (!force) {
    const existingFlight = inFlightEventFetches.get(cacheKey);
    if (existingFlight) return existingFlight;
  }

  const run = (async (): Promise<ToaEventData> => {
    try {
      const resolved = await resolveToaEventKey(cleanCode, seasonKey, apiKey);
      if (!resolved) {
        const miss = emptyToaData(`Evento ${cleanCode} no encontrado en TOA (${seasonKey})`);
        eventDataCache.set(cacheKey, { expiresAt: Date.now() + EVENT_DATA_TTL_MS, data: miss });
        return miss;
      }

      const { eventKey, eventName } = resolved;
      const [rawTeams, rawMatches, rawRankings] = await Promise.all([
        toaGet<any[]>(`/event/${encodeURIComponent(eventKey)}/teams`, apiKey, { revalidate: 300, force }),
        toaGet<any[]>(`/event/${encodeURIComponent(eventKey)}/matches`, apiKey, { revalidate: 45, force }),
        toaGet<any[]>(`/event/${encodeURIComponent(eventKey)}/rankings`, apiKey, { revalidate: 45, force }),
      ]);

      const teams = new Map<number, { teamNumber: number; name: string }>();
      for (const row of Array.isArray(rawTeams) ? rawTeams : []) {
        const teamNum = Number(row.team?.team_number ?? row.team_number ?? row.team_key ?? 0) || 0;
        if (!teamNum) continue;
        const name = String(row.team?.team_name_short || row.team_name_short || `Equipo ${teamNum}`).trim();
        teams.set(teamNum, { teamNumber: teamNum, name });
      }

      const rankings = new Map<number, ToaTeamOfficial>();
      for (const r of Array.isArray(rawRankings) ? rawRankings : []) {
        const teamNum = Number(r.team?.team_number ?? r.team_key ?? 0) || 0;
        if (!teamNum) continue;
        const teamName = String(
          r.team?.team_name_short || teams.get(teamNum)?.name || `Equipo ${teamNum}`
        ).trim();
        if (!teams.has(teamNum)) {
          teams.set(teamNum, { teamNumber: teamNum, name: teamName });
        }
        rankings.set(teamNum, {
          rank: Number(r.rank) || 0,
          rankChange: Number(r.rank_change) || 0,
          toaOpr: Math.round((Number(r.opr) || 0) * 100) / 100,
          toaNpOpr: Math.round((Number(r.np_opr) || 0) * 100) / 100,
          wins: Number(r.wins) || 0,
          losses: Number(r.losses) || 0,
          ties: Number(r.ties) || 0,
          played: Number(r.played) || 0,
          rp: Number(r.ranking_points) || 0,
          tbp: Number(r.tie_breaker_points) || 0,
          highScore: Number(r.highest_qual_score) || 0,
          dq: Number(r.disqualified) || 0,
          teamName,
        });
      }

      const matches: ToaEventMatch[] = [];
      for (const m of Array.isArray(rawMatches) ? rawMatches : []) {
        const { red1, red2, blue1, blue2 } = parseStations(m.participants || []);
        const level: 'QUALS' | 'PLAYOFFS' = Number(m.tournament_level) === 1 ? 'QUALS' : 'PLAYOFFS';
        const matchNum = parseMatchNumber(m.match_name, m.match_key);
        const rawRed = Number(m.red_score);
        const rawBlue = Number(m.blue_score);
        const played = Number.isFinite(rawRed) && Number.isFinite(rawBlue) && rawRed >= 0 && rawBlue >= 0;
        const redPenalty = Math.max(0, Number(m.red_penalty) || 0);
        const bluePenalty = Math.max(0, Number(m.blue_penalty) || 0);
        const rawRedAuto = Number(m.red_auto_score);
        const rawBlueAuto = Number(m.blue_auto_score);
        const rawRedTele = Number(m.red_tele_score);
        const rawBlueTele = Number(m.blue_tele_score);

        matches.push({
          matchKey: String(m.match_key || ''),
          matchName: String(m.match_name || `Match ${matchNum}`),
          level,
          matchNum,
          scheduledTime: m.scheduled_time || null,
          actualStartTime: m.match_start_time || null,
          played,
          red1,
          red2,
          blue1,
          blue2,
          redScore: played ? rawRed : null,
          blueScore: played ? rawBlue : null,
          redPenalty,
          bluePenalty,
          redNpScore: played ? Math.max(0, rawRed - redPenalty) : null,
          blueNpScore: played ? Math.max(0, rawBlue - bluePenalty) : null,
          redAuto: played && Number.isFinite(rawRedAuto) && rawRedAuto >= 0 ? rawRedAuto : null,
          blueAuto: played && Number.isFinite(rawBlueAuto) && rawBlueAuto >= 0 ? rawBlueAuto : null,
          redTele: played && Number.isFinite(rawRedTele) && rawRedTele >= 0 ? rawRedTele : null,
          blueTele: played && Number.isFinite(rawBlueTele) && rawBlueTele >= 0 ? rawBlueTele : null,
        });
      }

      matches.sort((a, b) => {
        if (a.level !== b.level) return a.level === 'QUALS' ? -1 : 1;
        return a.matchNum - b.matchNum;
      });

      const data: ToaEventData = {
        available: true,
        eventKey,
        eventName,
        teams,
        rankings,
        matches,
        updatedAt: new Date().toISOString(),
      };
      eventDataCache.set(cacheKey, { expiresAt: Date.now() + EVENT_DATA_TTL_MS, data });
      return data;
    } catch (err: any) {
      console.warn(`Error consultando TOA para ${cleanCode}:`, err?.message || err);
      return emptyToaData(err?.message || 'Error consultando TOA');
    } finally {
      inFlightEventFetches.delete(cacheKey);
    }
  })();

  if (!force) {
    inFlightEventFetches.set(cacheKey, run);
  }
  return run;
}
