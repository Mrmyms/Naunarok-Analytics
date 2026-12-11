import { neon } from '@neondatabase/serverless';
import type {
  MatchRecord,
  PicklistEntry,
  PitPhotoMeta,
  PitProfile,
  TimestoneMatchSim,
  TimestoneStandingRow,
  TimestoneTeamMetric,
} from '@/lib/types';

const RESERVED_DEFAULT_CODES = new Set(['', 'DEFAULT', 'GENERAL', 'MANUAL', 'ALL']);

export type ProgramType = 'FTC' | 'FRC';

export function getSql() {
  const connectionString =
    process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();

  if (!connectionString) {
    throw new Error(
      'Faltan credenciales DATABASE_URL / POSTGRES_URL en variables de entorno para conectar con Neon Postgres.'
    );
  }

  return neon(connectionString);
}

export function normalizeEventCode(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);

  if (!cleaned || RESERVED_DEFAULT_CODES.has(cleaned)) {
    return '';
  }

  return cleaned;
}

export function resolveEventCode(requestedEvent?: string, availableEvents?: string[]): string {
  const requested = normalizeEventCode(requestedEvent);
  if (requested) return requested;

  const envEvent = normalizeEventCode(process.env.TIMESTONE_EVENT || 'MXTLQ');
  if (envEvent) return envEvent;

  return availableEvents?.[0] || 'MXTLQ';
}

let schemaReady = false;
let schemaPromise: Promise<void> | null = null;

export async function ensureAnalyticsSchema(): Promise<void> {
  if (schemaReady) return;
  if (schemaPromise) return schemaPromise;

  schemaPromise = (async () => {
    const sql = getSql();

    await Promise.all([
      sql`
        CREATE TABLE IF NOT EXISTS match_scouting (
          id BIGSERIAL PRIMARY KEY,
          queue_id TEXT UNIQUE,
          program TEXT NOT NULL DEFAULT 'FTC',
          season INTEGER NOT NULL DEFAULT 2026,
          event_code TEXT NOT NULL DEFAULT '',
          event_name TEXT NOT NULL DEFAULT '',
          match_level TEXT NOT NULL DEFAULT 'Quals',
          match_number INTEGER NOT NULL DEFAULT 0,
          team_number INTEGER NOT NULL DEFAULT 0,
          alliance TEXT NOT NULL DEFAULT 'AZUL',
          scouter TEXT NOT NULL DEFAULT 'Scouter 4010',
          start_pos TEXT NOT NULL DEFAULT 'Sin pos.',
          robot_status TEXT NOT NULL DEFAULT '100% Operativo',
          minor_fouls INTEGER NOT NULL DEFAULT 0,
          major_fouls INTEGER NOT NULL DEFAULT 0,
          card_status TEXT NOT NULL DEFAULT 'Ninguna',
          driver_rating INTEGER NOT NULL DEFAULT 3,
          notes TEXT NOT NULL DEFAULT '',
          auto_pts INTEGER NOT NULL DEFAULT 0,
          teleop_pts INTEGER NOT NULL DEFAULT 0,
          foul_pts INTEGER NOT NULL DEFAULT 0,
          net_pts INTEGER NOT NULL DEFAULT 0,
          metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
          captured_at TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      sql`
        CREATE TABLE IF NOT EXISTS pit_scouting (
          id BIGSERIAL PRIMARY KEY,
          program TEXT NOT NULL DEFAULT 'FTC',
          season INTEGER NOT NULL DEFAULT 2026,
          event_code TEXT NOT NULL DEFAULT '',
          team_number INTEGER NOT NULL,
          team_name TEXT NOT NULL DEFAULT '',
          scouter TEXT NOT NULL DEFAULT 'Scouter 4010',
          chassis_type TEXT NOT NULL DEFAULT '',
          weight_lb NUMERIC(8, 2),
          driver_hours TEXT NOT NULL DEFAULT '',
          preferred_role TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          specs JSONB NOT NULL DEFAULT '{}'::jsonb,
          photo_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
          captured_at TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      sql`
        CREATE TABLE IF NOT EXISTS pit_photos (
          photo_id TEXT PRIMARY KEY,
          pit_entry_id BIGINT REFERENCES pit_scouting(id) ON DELETE SET NULL,
          program TEXT NOT NULL DEFAULT 'FTC',
          season INTEGER NOT NULL DEFAULT 2026,
          event_code TEXT NOT NULL DEFAULT '',
          team_number INTEGER NOT NULL DEFAULT 0,
          file_name TEXT NOT NULL DEFAULT 'photo.jpg',
          mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
          caption TEXT NOT NULL DEFAULT '',
          size_bytes INTEGER NOT NULL DEFAULT 0,
          blob_url TEXT,
          image_data BYTEA,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      sql`
        CREATE TABLE IF NOT EXISTS timestone_rankings (
          program TEXT NOT NULL DEFAULT 'FTC',
          season INTEGER NOT NULL DEFAULT 2026,
          event_code TEXT NOT NULL,
          team_number INTEGER NOT NULL,
          rank_epa INTEGER NOT NULL DEFAULT 0,
          team_name TEXT NOT NULL DEFAULT '',
          matches INTEGER NOT NULL DEFAULT 0,
          epa DOUBLE PRECISION NOT NULL DEFAULT 0,
          epa_operational DOUBLE PRECISION NOT NULL DEFAULT 0,
          score_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          auto_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          tele_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          end_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          fouls_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          tips_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          can_top_nectar BOOLEAN NOT NULL DEFAULT FALSE,
          flores_top DOUBLE PRECISION NOT NULL DEFAULT 0,
          piezas_flor DOUBLE PRECISION NOT NULL DEFAULT 0,
          reliability_pct DOUBLE PRECISION NOT NULL DEFAULT 100,
          excluded_old_failures INTEGER NOT NULL DEFAULT 0,
          pos_estimada TEXT NOT NULL DEFAULT 'NONE',
          opr DOUBLE PRECISION,
          dpr DOUBLE PRECISION,
          ccwm DOUBLE PRECISION,
          rank_off INTEGER,
          rank_def INTEGER,
          rank_comb_avg DOUBLE PRECISION,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (program, season, event_code, team_number)
        )
      `,
      sql`
        CREATE TABLE IF NOT EXISTS timestone_match_sims (
          program TEXT NOT NULL DEFAULT 'FTC',
          season INTEGER NOT NULL DEFAULT 2026,
          event_code TEXT NOT NULL,
          match_level TEXT NOT NULL DEFAULT 'Quals',
          match_number INTEGER NOT NULL,
          jugado BOOLEAN NOT NULL DEFAULT FALSE,
          red1 INTEGER NOT NULL DEFAULT 0,
          red2 INTEGER NOT NULL DEFAULT 0,
          red3 INTEGER NOT NULL DEFAULT 0,
          blue1 INTEGER NOT NULL DEFAULT 0,
          blue2 INTEGER NOT NULL DEFAULT 0,
          blue3 INTEGER NOT NULL DEFAULT 0,
          red_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          blue_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          red_win_pct DOUBLE PRECISION NOT NULL DEFAULT 50,
          blue_win_pct DOUBLE PRECISION NOT NULL DEFAULT 50,
          tie_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
          ganador_est TEXT NOT NULL DEFAULT 'EMPATE',
          red_flores_tap DOUBLE PRECISION NOT NULL DEFAULT 0,
          blue_flores_tap DOUBLE PRECISION NOT NULL DEFAULT 0,
          red_auto_conflict BOOLEAN NOT NULL DEFAULT FALSE,
          blue_auto_conflict BOOLEAN NOT NULL DEFAULT FALSE,
          red_rps_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          blue_rps_est DOUBLE PRECISION NOT NULL DEFAULT 0,
          red_real DOUBLE PRECISION,
          blue_real DOUBLE PRECISION,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (program, season, event_code, match_level, match_number)
        )
      `,
      sql`
        CREATE TABLE IF NOT EXISTS timestone_standings (
          program TEXT NOT NULL DEFAULT 'FTC',
          season INTEGER NOT NULL DEFAULT 2026,
          event_code TEXT NOT NULL,
          team_number INTEGER NOT NULL,
          rank_proyectado INTEGER NOT NULL DEFAULT 0,
          team_name TEXT NOT NULL DEFAULT '',
          pj_jugados INTEGER NOT NULL DEFAULT 0,
          pj_restantes INTEGER NOT NULL DEFAULT 0,
          pj_sim INTEGER NOT NULL DEFAULT 0,
          rps_reales DOUBLE PRECISION NOT NULL DEFAULT 0,
          rps_totales DOUBLE PRECISION NOT NULL DEFAULT 0,
          rp_promedio DOUBLE PRECISION NOT NULL DEFAULT 0,
          score_acumulado DOUBLE PRECISION NOT NULL DEFAULT 0,
          score_promedio DOUBLE PRECISION NOT NULL DEFAULT 0,
          rank_min INTEGER NOT NULL DEFAULT 0,
          rank_max INTEGER NOT NULL DEFAULT 0,
          prob_top4_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (program, season, event_code, team_number)
        )
      `,
      sql`
        CREATE TABLE IF NOT EXISTS picklist_entries (
          id BIGSERIAL PRIMARY KEY,
          program TEXT NOT NULL DEFAULT 'FTC',
          season INTEGER NOT NULL DEFAULT 2026,
          event_code TEXT NOT NULL,
          team_number INTEGER NOT NULL,
          tag TEXT NOT NULL DEFAULT 'none',
          rank_order INTEGER NOT NULL DEFAULT 9999,
          notes TEXT NOT NULL DEFAULT '',
          updated_by TEXT NOT NULL DEFAULT 'Equipo',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (program, season, event_code, team_number)
        )
      `,
      sql`
        CREATE TABLE IF NOT EXISTS ftcscout_event_cache (
          cache_key TEXT PRIMARY KEY,
          season INTEGER NOT NULL DEFAULT 2026,
          event_code TEXT NOT NULL,
          payload JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
    ]);

    await Promise.all([
      sql`ALTER TABLE timestone_match_sims ADD COLUMN IF NOT EXISTS red3 INTEGER NOT NULL DEFAULT 0`,
      sql`ALTER TABLE timestone_match_sims ADD COLUMN IF NOT EXISTS blue3 INTEGER NOT NULL DEFAULT 0`,
      sql`CREATE INDEX IF NOT EXISTS idx_match_scouting_lookup ON match_scouting (program, season, event_code)`,
      sql`CREATE INDEX IF NOT EXISTS idx_pit_scouting_lookup ON pit_scouting (program, season, event_code)`,
      sql`CREATE INDEX IF NOT EXISTS idx_pit_photos_lookup ON pit_photos (program, season, event_code)`,
      sql`CREATE INDEX IF NOT EXISTS idx_picklist_entries_lookup ON picklist_entries (program, season, event_code)`,
    ]);

    schemaReady = true;
  })().catch((err) => {
    schemaPromise = null;
    throw err;
  });

  return schemaPromise;
}

async function withSchemaFallback<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    const code = String(err?.code ?? '');
    const msg = String(err?.message ?? '');
    if (code === '42P01' || msg.includes('does not exist')) {
      await ensureAnalyticsSchema();
      return await fn();
    }
    throw err;
  }
}

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const parsed = Number(String(v ?? '').replace('%', '').trim());
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toOptNum(v: unknown): number | null {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  const s = String(v ?? '').trim().toUpperCase();
  return s === 'SI' || s === 'SÍ' || s === 'TRUE' || s === '1';
}

function parseFlowerOwnedCount(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Math.max(0, Math.min(4, Math.round(v)));
  }
  const s = String(v ?? '').trim();
  if (!s) return 0;
  const upper = s.toUpperCase();
  if (upper === 'CONTROLÓ FLOR' || upper === 'CONTROLO FLOR' || upper === 'SI' || upper === 'SÍ' || upper === 'TRUE') {
    return 1;
  }
  if (upper === 'NINGUNA' || upper === 'PERDIÓ CONTROL' || upper === 'PERDIO CONTROL' || upper === 'NO COMPITIÓ' || upper === 'NO COMPITIO' || upper === 'NO') {
    return 0;
  }
  const match = s.match(/^(\d+)/);
  if (match) {
    return Math.max(0, Math.min(4, Number(match[1])));
  }
  return 0;
}

function splitStrArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((s) => String(s ?? '').trim()).filter(Boolean);
  }
  return String(val ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const EVENTS_CACHE_TTL_MS = 60_000;
const availableEventsCache = new Map<string, { expiresAt: number; events: string[] }>();

export async function listAvailableEvents(
  program: ProgramType = 'FTC',
  season = 2026,
  force = false
): Promise<string[]> {
  const cacheKey = `${program}:${season}`;
  const now = Date.now();
  const cached = availableEventsCache.get(cacheKey);
  if (!force && cached && cached.expiresAt > now) {
    return cached.events;
  }

  return withSchemaFallback(async () => {
    const sql = getSql();

    const rows = await sql`
      SELECT DISTINCT event_code FROM (
        SELECT event_code FROM match_scouting WHERE program = ${program} AND season = ${season} AND event_code <> ''
        UNION
        SELECT event_code FROM pit_scouting WHERE program = ${program} AND season = ${season} AND event_code <> ''
        UNION
        SELECT event_code FROM timestone_rankings WHERE program = ${program} AND season = ${season} AND event_code <> ''
        UNION
        SELECT event_code FROM timestone_match_sims WHERE program = ${program} AND season = ${season} AND event_code <> ''
        UNION
        SELECT event_code FROM timestone_standings WHERE program = ${program} AND season = ${season} AND event_code <> ''
      ) ev
      ORDER BY event_code ASC
    `;

    const events = rows
      .map((r) => normalizeEventCode(String(r.event_code ?? '')))
      .filter(Boolean);
    availableEventsCache.set(cacheKey, { expiresAt: now + EVENTS_CACHE_TTL_MS, events });
    return events;
  });
}

export async function fetchMatchScoutingFromDb(
  eventCode: string,
  program: ProgramType = 'FTC',
  season = 2026
): Promise<MatchRecord[]> {
  const normEvent = normalizeEventCode(eventCode);

  const rows = await withSchemaFallback(async () => {
    const sql = getSql();
    return await sql`
      SELECT *
      FROM match_scouting
      WHERE program = ${program}
        AND season = ${season}
        AND event_code = ${normEvent}
      ORDER BY match_number ASC, created_at ASC, id ASC
    `;
  });

  return rows
    .map((row: Record<string, any>, idx: number): MatchRecord | null => {
      const team = toNum(row.team_number, 0);
      if (!team) return null;

      const m = (row.metrics && typeof row.metrics === 'object' ? row.metrics : {}) as Record<
        string,
        any
      >;
      const rawStart = String(row.start_pos ?? 'Sin pos.').trim();
      const startPos = /^[A-E]$/i.test(rawStart) ? rawStart.toUpperCase() : rawStart || 'Sin pos.';
      const rawAlliance = String(row.alliance ?? 'AZUL').trim().toUpperCase();
      const alliance = ['ROJO', 'ROJA', 'RED'].includes(rawAlliance) ? 'ROJO' : 'AZUL';

      const endgameLevelRaw = String(m.endgameLevel ?? 'NONE').trim().toUpperCase();
      const endgameLevel: 'NVL3' | 'NVL2' | 'NVL1' | 'NONE' =
        endgameLevelRaw === 'NVL3' || endgameLevelRaw === 'NVL2' || endgameLevelRaw === 'NVL1'
          ? endgameLevelRaw
          : 'NONE';

      return {
        id: Number(row.id ?? idx + 1),
        timestamp: String(row.captured_at || row.created_at || ''),
        match: toNum(row.match_number, idx + 1),
        team,
        alliance,
        scouter: String(row.scouter ?? 'Scouter'),
        startPos,
        autoLeave: toBool(m.autoLeave),
        autoPark: toBool(m.autoPark),
        autoHivePollen: toNum(m.autoHivePollen),
        autoHiveNectar: toNum(m.autoHiveNectar),
        autoFlowerPollen: toNum(m.autoFlowerPollen),
        autoFlowerNectar: toNum(m.autoFlowerNectar),
        teleopHivePollen: toNum(m.teleopHivePollen),
        teleopHiveNectar: toNum(m.teleopHiveNectar),
        flowerOwnership: String(m.flowerOwner ?? '0'),
        flowerOwnedCount: parseFlowerOwnedCount(m.flowerOwner),
        teleopFlowerPollen: toNum(m.flowerPollen),
        teleopFlowerNectar: toNum(m.flowerNectar),
        bottomNectar: toBool(m.bottomNectar),
        gardenElements: toNum(m.gardenElements),
        gardenDescore: toBool(m.gardenDescore),
        teleopPark: toBool(m.teleopPark),
        status: String(row.robot_status ?? '100% Operativo'),
        minorFouls: toNum(row.minor_fouls),
        majorFouls: toNum(row.major_fouls),
        cards: String(row.card_status ?? 'Ninguna'),
        driverSkill: toNum(row.driver_rating, 3),
        notes: String(row.notes ?? ''),
        autoScore: toNum(row.auto_pts),
        teleScore: toNum(row.teleop_pts),
        foulsScore: toNum(row.foul_pts),
        netScore: toNum(row.net_pts),
        ...(program === 'FRC'
          ? {
              frcMetrics: {
                preload: (['BLOCK', 'DISC', 'NONE'].includes(String(m.preload || '').toUpperCase())
                  ? String(m.preload).toUpperCase()
                  : 'NONE') as 'NONE' | 'BLOCK' | 'DISC',
                autoMove: toBool(m.autoMove),
                autoBlocks: toNum(m.autoBlocks),
                autoDiscsLvl1: toNum(m.autoDiscsLvl1),
                autoDiscsLvl2: toNum(m.autoDiscsLvl2),
                teleBlocks: toNum(m.teleBlocks),
                teleBlocksDouble: toNum(m.teleBlocksDouble),
                forgeLvl1: toNum(m.forgeLvl1),
                forgeLvl2: toNum(m.forgeLvl2),
                forgeLvl3: toNum(m.forgeLvl3),
                teleDiscsLvl1: toNum(m.teleDiscsLvl1),
                teleDiscsLvl2: toNum(m.teleDiscsLvl2),
                throneLevel: (['LVL2', 'LVL1', 'NONE'].includes(
                  String(m.throneLevel ?? m.endgameLevel ?? '').toUpperCase()
                )
                  ? String(m.throneLevel ?? m.endgameLevel).toUpperCase()
                  : 'NONE') as 'NONE' | 'LVL1' | 'LVL2',
                throneCoopClimb: toBool(m.throneCoopClimb),
                doublePointsTriggered: toBool(m.doublePointsTriggered),
                crossMidfield: toBool(m.crossMidfield),
                autoNvl1: toBool(m.autoNvl1),
                gloton: toBool(m.gloton),
                shooter: toBool(m.shooter),
                endgameLevel,
                humanFuel: toNum(m.humanFuel),
                allianceAutoScore: toNum(m.allianceAutoScore ?? row.auto_pts),
                allianceTeleScore: toNum(m.allianceTeleScore ?? row.teleop_pts),
              },
            }
          : {}),
      };
    })
    .filter((m): m is MatchRecord => m !== null);
}

export async function fetchTimestoneFromDb(
  eventCode: string,
  program: ProgramType = 'FTC',
  season = 2026
): Promise<{
  teams: TimestoneTeamMetric[];
  matches: TimestoneMatchSim[];
  standings: TimestoneStandingRow[];
  updatedAt: string | null;
}> {
  const normEvent = normalizeEventCode(eventCode);

  if (!normEvent) {
    return { teams: [], matches: [], standings: [], updatedAt: null };
  }

  const [rankRows, matchRows, standRows] = await withSchemaFallback(async () => {
    const sql = getSql();
    return await Promise.all([
      sql`
        SELECT *
        FROM timestone_rankings
        WHERE program = ${program} AND season = ${season} AND event_code = ${normEvent}
        ORDER BY rank_epa ASC, team_number ASC
      `,
      sql`
        SELECT *
        FROM timestone_match_sims
        WHERE program = ${program} AND season = ${season} AND event_code = ${normEvent}
        ORDER BY
          CASE UPPER(match_level)
            WHEN 'QUALS' THEN 0
            WHEN 'SEMIS' THEN 1
            WHEN 'DOUBLEELIM' THEN 2
            WHEN 'FINALS' THEN 3
            ELSE 9
          END,
          match_number ASC
      `,
      sql`
        SELECT *
        FROM timestone_standings
        WHERE program = ${program} AND season = ${season} AND event_code = ${normEvent}
        ORDER BY rank_proyectado ASC, team_number ASC
      `,
    ]);
  });

  let latestMs: number | null = null;
  const trackUpdatedAt = (rawTs: unknown) => {
    if (!rawTs) return;
    const ms = rawTs instanceof Date ? rawTs.getTime() : Date.parse(String(rawTs));
    if (Number.isFinite(ms) && (latestMs === null || ms > latestMs)) {
      latestMs = ms;
    }
  };

  const teams: TimestoneTeamMetric[] = rankRows.map((r: Record<string, any>) => {
    trackUpdatedAt(r.updated_at);
    return {
      rankEpa: toNum(r.rank_epa, 0),
      team: toNum(r.team_number, 0),
      name: String(r.team_name ?? `Equipo ${r.team_number}`),
      matches: toNum(r.matches, 0),
      epa: toNum(r.epa, 0),
      epaOperational: toNum(r.epa_operational, toNum(r.epa, 0)),
      scoreEst: toNum(r.score_est, 0),
      autoEst: toNum(r.auto_est, 0),
      teleEst: toNum(r.tele_est, 0),
      endEst: toNum(r.end_est, 0),
      foulsEst: toNum(r.fouls_est, 0),
      tipsEst: toNum(r.tips_est, 0),
      canTopNectar: Boolean(r.can_top_nectar),
      floresTop: toNum(r.flores_top, 0),
      piezasFlor: toNum(r.piezas_flor, 0),
      reliabilityPct: toNum(r.reliability_pct, 100),
      excludedOldFailures: toNum(r.excluded_old_failures, 0),
      posEstimada: String(r.pos_estimada ?? 'NONE'),
      opr: toOptNum(r.opr),
      dpr: toOptNum(r.dpr),
      ccwm: toOptNum(r.ccwm),
      rankOff: toOptNum(r.rank_off),
      rankDef: toOptNum(r.rank_def),
      rankCombAvg: toOptNum(r.rank_comb_avg),
    };
  });

  const matches: TimestoneMatchSim[] = matchRows.map((r: Record<string, any>) => {
    trackUpdatedAt(r.updated_at);
    return {
      evento: String(r.event_code ?? normEvent),
      nivel: String(r.match_level ?? 'Quals'),
      match: toNum(r.match_number, 0),
      jugado: Boolean(r.jugado),
      red1: toNum(r.red1, 0),
      red2: toNum(r.red2, 0),
      red3: toNum(r.red3, 0),
      blue1: toNum(r.blue1, 0),
      blue2: toNum(r.blue2, 0),
      blue3: toNum(r.blue3, 0),
      redEst: toNum(r.red_est, 0),
      blueEst: toNum(r.blue_est, 0),
      redWinPct: toNum(r.red_win_pct, 50),
      blueWinPct: toNum(r.blue_win_pct, 50),
      tiePct: toNum(r.tie_pct, 0),
      ganadorEst: String(r.ganador_est ?? 'EMPATE'),
      redFloresTap: toNum(r.red_flores_tap, 0),
      blueFloresTap: toNum(r.blue_flores_tap, 0),
      redAutoConflict: Boolean(r.red_auto_conflict),
      blueAutoConflict: Boolean(r.blue_auto_conflict),
      redRpsEst: toNum(r.red_rps_est, 0),
      blueRpsEst: toNum(r.blue_rps_est, 0),
      redReal: toOptNum(r.red_real),
      blueReal: toOptNum(r.blue_real),
    };
  });

  const standings: TimestoneStandingRow[] = standRows.map((r: Record<string, any>) => {
    trackUpdatedAt(r.updated_at);
    return {
      rankProyectado: toNum(r.rank_proyectado, 0),
      team: toNum(r.team_number, 0),
      name: String(r.team_name ?? `Equipo ${r.team_number}`),
      pjJugados: toNum(r.pj_jugados, 0),
      pjRestantes: toNum(r.pj_restantes, 0),
      pjSim: toNum(r.pj_sim, 0),
      rpsReales: toNum(r.rps_reales, 0),
      rpsTotales: toNum(r.rps_totales, 0),
      rpPromedio: toNum(r.rp_promedio, 0),
      scoreAcumulado: toNum(r.score_acumulado, 0),
      scorePromedio: toNum(r.score_promedio, 0),
      rankMin: toNum(r.rank_min, 0),
      rankMax: toNum(r.rank_max, 0),
      probTop4Pct: toNum(r.prob_top4_pct, 0),
    };
  });

  return {
    teams,
    matches,
    standings,
    updatedAt: latestMs !== null ? new Date(latestMs).toISOString() : null,
  };
}

export async function fetchPitProfilesFromDb(
  eventCode: string,
  program: ProgramType = 'FTC',
  season = 2026
): Promise<Map<number, PitProfile>> {
  const normEvent = normalizeEventCode(eventCode);

  const [pitRows, photoRows] = await withSchemaFallback(async () => {
    const sql = getSql();
    return await Promise.all([
      sql`
        SELECT *
        FROM pit_scouting
        WHERE program = ${program}
          AND season = ${season}
          AND event_code = ${normEvent}
        ORDER BY created_at ASC, id ASC
      `,
      sql`
        SELECT photo_id, event_code, team_number, file_name, mime_type, caption, size_bytes, created_at
        FROM pit_photos
        WHERE program = ${program}
          AND season = ${season}
          AND (event_code = ${normEvent} OR event_code = '')
        ORDER BY created_at ASC
      `,
    ]);
  });

  const photoMetaById = new Map<string, PitPhotoMeta>();
  const photosByTeam = new Map<number, PitPhotoMeta[]>();

  for (const r of photoRows as Record<string, any>[]) {
    const photoId = String(r.photo_id ?? '').trim();
    if (!photoId) continue;

    const meta: PitPhotoMeta = {
      photoId,
      eventCode: String(r.event_code ?? normEvent),
      fileName: String(r.file_name ?? 'photo.jpg'),
      mimeType: String(r.mime_type ?? 'image/jpeg'),
      caption: String(r.caption ?? 'Vista General'),
      sizeBytes: toNum(r.size_bytes, 0),
      timestamp: r.created_at ? new Date(r.created_at).toLocaleString('es-MX') : '',
    };

    if (!photoMetaById.has(photoId) || String(r.event_code ?? '') === normEvent) {
      photoMetaById.set(photoId, meta);
    }

    const teamNum = toNum(r.team_number, 0);
    if (teamNum > 0 && String(r.event_code ?? '') === normEvent) {
      const list = photosByTeam.get(teamNum) || [];
      if (!list.some((p) => p.photoId === photoId)) {
        list.push(meta);
        photosByTeam.set(teamNum, list);
      }
    }
  }

  const pitByTeam = new Map<number, PitProfile>();

  for (const r of pitRows as Record<string, any>[]) {
    const teamNum = toNum(r.team_number, 0);
    if (!teamNum) continue;

    const specs = (r.specs && typeof r.specs === 'object' ? r.specs : {}) as Record<string, any>;
    const rowPhotoIds = splitStrArray(r.photo_ids);
    const existing = pitByTeam.get(teamNum);
    const mergedPhotosMap = new Map<string, PitPhotoMeta>();

    if (existing) {
      for (const p of existing.photos) mergedPhotosMap.set(p.photoId, p);
    }
    for (const pid of rowPhotoIds) {
      const meta = photoMetaById.get(pid) || {
        photoId: pid,
        eventCode: normEvent,
        fileName: 'photo.jpg',
        mimeType: 'image/jpeg',
        caption: 'Vista General',
        sizeBytes: 0,
        timestamp: '',
      };
      mergedPhotosMap.set(pid, meta);
    }
    for (const p of photosByTeam.get(teamNum) || []) {
      if (!mergedPhotosMap.has(p.photoId)) mergedPhotosMap.set(p.photoId, p);
    }

    pitByTeam.set(teamNum, {
      timestamp: String(r.captured_at || (r.created_at ? new Date(r.created_at).toLocaleString('es-MX') : '')),
      team: teamNum,
      teamName: String(r.team_name ?? '').trim(),
      scouter: String(r.scouter ?? '').trim(),
      chassisType: String(r.chassis_type ?? '').trim(),
      weightLb: toOptNum(r.weight_lb),
      intakeType: String(specs.intakeType ?? '').trim(),
      capacity: String(specs.capacity ?? specs.fuelCapacity ?? '').trim(),
      hiveMech: String(specs.hiveMech ?? specs.forgeMech ?? specs.shooterMech ?? '').trim(),
      flowerMech: String(specs.flowerMech ?? specs.armoryMech ?? '').trim(),
      autoRoutines: splitStrArray(specs.autoRoutines).length > 0
        ? splitStrArray(specs.autoRoutines)
        : [
            specs.autoBlocks ? 'Auto Blocks' : '',
            specs.autoDiscs ? 'Auto Discs' : '',
            specs.preferredPreload && specs.preferredPreload !== 'NONE'
              ? `Preload ${specs.preferredPreload}`
              : '',
          ].filter(Boolean),
      autoSide: String(specs.autoSide ?? specs.maxThroneLevel ?? '').trim(),
      sensorsVision: splitStrArray(specs.sensorsVision),
      claimedAutoPoints: toNum(specs.claimedAutoPoints, 0),
      driverHours: String(r.driver_hours ?? '').trim(),
      preferredRole: String(r.preferred_role ?? '').trim(),
      notes: String(r.notes ?? '').trim(),
      photos: Array.from(mergedPhotosMap.values()),
    });
  }

  return pitByTeam;
}

export async function fetchPitPhotoByIdFromDb(photoId: string): Promise<{
  blobUrl: string | null;
  buffer: Buffer | null;
  mimeType: string;
  fileName: string;
} | null> {
  const cleanId = photoId.trim();
  if (!cleanId) return null;

  const rows = await withSchemaFallback(async () => {
    const sql = getSql();
    return await sql`
      SELECT
        photo_id,
        file_name,
        mime_type,
        blob_url,
        encode(image_data, 'base64') AS image_base64
      FROM pit_photos
      WHERE photo_id = ${cleanId}
      LIMIT 1
    `;
  });

  const row = rows[0] as Record<string, any> | undefined;
  if (!row) return null;

  const blobUrl = row.blob_url ? String(row.blob_url) : null;
  const buffer = row.image_base64 ? Buffer.from(String(row.image_base64), 'base64') : null;

  return {
    blobUrl,
    buffer,
    mimeType: String(row.mime_type || 'image/jpeg'),
    fileName: String(row.file_name || 'photo.jpg'),
  };
}

const VALID_PICK_TAGS = new Set(['none', 'top', 'pick', 'avoid', 'drafted']);

function normalizePickTag(raw: unknown): PicklistEntry['tag'] {
  const s = String(raw ?? 'none').trim().toLowerCase();
  return VALID_PICK_TAGS.has(s) ? (s as PicklistEntry['tag']) : 'none';
}

export async function fetchPicklistFromDb(
  eventCode: string,
  program: ProgramType = 'FTC',
  season = 2026
): Promise<PicklistEntry[]> {
  const normEvent = normalizeEventCode(eventCode);
  if (!normEvent) return [];

  const rows = await withSchemaFallback(async () => {
    const sql = getSql();
    return await sql`
      SELECT
        event_code,
        team_number,
        tag,
        rank_order,
        notes,
        updated_by,
        updated_at
      FROM picklist_entries
      WHERE program = ${program}
        AND season = ${season}
        AND event_code = ${normEvent}
      ORDER BY rank_order ASC, updated_at ASC
    `;
  });

  return (rows as Record<string, any>[]).map((r) => ({
    eventCode: String(r.event_code),
    teamNumber: toNum(r.team_number, 0),
    tag: normalizePickTag(r.tag),
    rankOrder: toNum(r.rank_order, 9999),
    notes: String(r.notes ?? ''),
    updatedBy: String(r.updated_by || 'Equipo'),
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
  }));
}

export async function upsertPicklistEntry(params: {
  eventCode: string;
  teamNumber: number;
  tag?: PicklistEntry['tag'];
  rankOrder?: number;
  notes?: string;
  updatedBy?: string;
  program?: ProgramType;
  season?: number;
}): Promise<PicklistEntry | null> {
  const normEvent = normalizeEventCode(params.eventCode);
  const teamNum = Math.round(Number(params.teamNumber));
  if (!normEvent || !Number.isFinite(teamNum) || teamNum <= 0) return null;

  const program = params.program ?? 'FTC';
  const season = params.season ?? 2026;
  const updatedBy = (params.updatedBy ?? '').trim().slice(0, 60) || 'Equipo';

  await ensureAnalyticsSchema();
  const sql = getSql();

  const existingRows = await sql`
    SELECT tag, rank_order, notes
    FROM picklist_entries
    WHERE program = ${program}
      AND season = ${season}
      AND event_code = ${normEvent}
      AND team_number = ${teamNum}
    LIMIT 1
  `;

  const prev = existingRows[0] as Record<string, any> | undefined;
  const nextTag = params.tag !== undefined ? normalizePickTag(params.tag) : normalizePickTag(prev?.tag ?? 'none');
  const nextOrder =
    params.rankOrder !== undefined && Number.isFinite(params.rankOrder)
      ? Math.round(params.rankOrder)
      : prev
        ? toNum(prev.rank_order, 9999)
        : 9999;
  const nextNotes = params.notes !== undefined ? String(params.notes).slice(0, 1200) : String(prev?.notes ?? '');

  const saved = await sql`
    INSERT INTO picklist_entries (
      program, season, event_code, team_number, tag, rank_order, notes, updated_by, updated_at
    )
    VALUES (
      ${program}, ${season}, ${normEvent}, ${teamNum}, ${nextTag}, ${nextOrder}, ${nextNotes}, ${updatedBy}, NOW()
    )
    ON CONFLICT (program, season, event_code, team_number)
    DO UPDATE SET
      tag = EXCLUDED.tag,
      rank_order = EXCLUDED.rank_order,
      notes = EXCLUDED.notes,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW()
    RETURNING event_code, team_number, tag, rank_order, notes, updated_by, updated_at
  `;

  const row = saved[0] as Record<string, any>;
  return {
    eventCode: String(row.event_code),
    teamNumber: toNum(row.team_number, teamNum),
    tag: normalizePickTag(row.tag),
    rankOrder: toNum(row.rank_order, nextOrder),
    notes: String(row.notes ?? ''),
    updatedBy: String(row.updated_by || updatedBy),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

export async function reorderPicklistInDb(params: {
  eventCode: string;
  orderedTeams: number[];
  updatedBy?: string;
  program?: ProgramType;
  season?: number;
}): Promise<void> {
  const normEvent = normalizeEventCode(params.eventCode);
  if (!normEvent) return;

  const program = params.program ?? 'FTC';
  const season = params.season ?? 2026;
  const updatedBy = (params.updatedBy ?? '').trim().slice(0, 60) || 'Equipo';

  await ensureAnalyticsSchema();
  const sql = getSql();

  const cleanTeams = Array.from(
    new Set(params.orderedTeams.map((t) => Math.round(Number(t))).filter((t) => Number.isFinite(t) && t > 0))
  );

  for (let i = 0; i < cleanTeams.length; i++) {
    const t = cleanTeams[i];
    const order = i + 1;
    await sql`
      INSERT INTO picklist_entries (
        program, season, event_code, team_number, tag, rank_order, notes, updated_by, updated_at
      )
      VALUES (
        ${program}, ${season}, ${normEvent}, ${t}, 'pick', ${order}, '', ${updatedBy}, NOW()
      )
      ON CONFLICT (program, season, event_code, team_number)
      DO UPDATE SET
        rank_order = EXCLUDED.rank_order,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
    `;
  }
}

export async function seedPicklistInDb(params: {
  eventCode: string;
  entries: Array<{ teamNumber: number; tag: PicklistEntry['tag']; rankOrder: number }>;
  updatedBy?: string;
  program?: ProgramType;
  season?: number;
}): Promise<void> {
  const normEvent = normalizeEventCode(params.eventCode);
  if (!normEvent || params.entries.length === 0) return;

  const program = params.program ?? 'FTC';
  const season = params.season ?? 2026;
  const updatedBy = (params.updatedBy ?? '').trim().slice(0, 60) || 'Equipo';

  await ensureAnalyticsSchema();
  const sql = getSql();

  for (const entry of params.entries) {
    const t = Math.round(Number(entry.teamNumber));
    if (!Number.isFinite(t) || t <= 0) continue;
    const tag = normalizePickTag(entry.tag);
    const order = Math.round(Number(entry.rankOrder) || 9999);
    await sql`
      INSERT INTO picklist_entries (
        program, season, event_code, team_number, tag, rank_order, notes, updated_by, updated_at
      )
      VALUES (
        ${program}, ${season}, ${normEvent}, ${t}, ${tag}, ${order}, '', ${updatedBy}, NOW()
      )
      ON CONFLICT (program, season, event_code, team_number)
      DO UPDATE SET
        tag = EXCLUDED.tag,
        rank_order = EXCLUDED.rank_order,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
    `;
  }
}

export async function resetPicklistDraftedInDb(
  eventCode: string,
  updatedBy = 'Equipo',
  program: ProgramType = 'FTC',
  season = 2026
): Promise<void> {
  const normEvent = normalizeEventCode(eventCode);
  if (!normEvent) return;

  await ensureAnalyticsSchema();
  const sql = getSql();

  await sql`
    UPDATE picklist_entries
    SET tag = 'pick',
        updated_by = ${updatedBy.trim().slice(0, 60) || 'Equipo'},
        updated_at = NOW()
    WHERE program = ${program}
      AND season = ${season}
      AND event_code = ${normEvent}
      AND tag = 'drafted'
  `;
}

export async function readFtcScoutCacheFromDb(
  eventCode: string,
  season = 2026
): Promise<Record<string, any> | null> {
  const normEvent = normalizeEventCode(eventCode);
  if (!normEvent) return null;
  const cacheKey = `${season}:${normEvent}`;

  const rows = await withSchemaFallback(async () => {
    const sql = getSql();
    return await sql`
      SELECT payload
      FROM ftcscout_event_cache
      WHERE cache_key = ${cacheKey}
      LIMIT 1
    `;
  });

  const payload = rows[0]?.payload;
  if (!payload || typeof payload !== 'object') return null;
  return payload as Record<string, any>;
}

export async function saveFtcScoutCacheToDb(
  eventCode: string,
  season: number,
  payload: Record<string, any>
): Promise<void> {
  const normEvent = normalizeEventCode(eventCode);
  if (!normEvent || !payload || typeof payload !== 'object') return;
  const cacheKey = `${season}:${normEvent}`;
  const payloadJson = JSON.stringify(payload);

  await ensureAnalyticsSchema();
  const sql = getSql();
  await sql`
    INSERT INTO ftcscout_event_cache (cache_key, season, event_code, payload, updated_at)
    VALUES (${cacheKey}, ${season}, ${normEvent}, ${payloadJson}::jsonb, NOW())
    ON CONFLICT (cache_key)
    DO UPDATE SET
      payload = EXCLUDED.payload,
      updated_at = NOW()
  `;
}
