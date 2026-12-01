#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { neon } from '@neondatabase/serverless';

const ROOT = process.cwd();

function loadEnvLocal() {
  const envPath = path.resolve(ROOT, '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

async function checkNeonPostgres() {
  const url = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
  if (!url) {
    throw new Error('Falta DATABASE_URL o POSTGRES_URL en .env.local o en el entorno');
  }

  const sql = neon(url);

  const counts = await sql`
    SELECT
      (SELECT COUNT(*)::int FROM match_scouting) AS match_count,
      (SELECT COUNT(*)::int FROM pit_scouting) AS pit_count,
      (SELECT COUNT(*)::int FROM pit_photos) AS photo_count
  `;
  const c = counts[0];
  console.log(
    `[PASS] Neon Postgres conectado: match_scouting=${c.match_count}, pit_scouting=${c.pit_count}, pit_photos=${c.photo_count}`
  );

  const eventSummaries = await sql`
    SELECT
      r.event_code,
      COUNT(*)::int AS rank_count,
      COUNT(*) FILTER (WHERE r.opr IS NOT NULL)::int AS opr_count,
      MAX(r.updated_at) AS updated_at
    FROM timestone_rankings r
    GROUP BY r.event_code
    ORDER BY r.event_code ASC
  `;

  if (eventSummaries.length === 0) {
    console.log('[INFO] Aún no hay simulaciones en timestone_rankings (ejecuta timestone_ftc_2026_2027_v2.py).');
  } else {
    for (const ev of eventSummaries) {
      console.log(
        `[PASS] Timestone evento ${ev.event_code}: ${ev.rank_count} equipos, OPR/DPR/CCWM=${ev.opr_count > 0 ? 'SI' : 'FALLBACK_TS'}, Updated_At=${ev.updated_at}`
      );
    }
  }
}

async function checkFTCScout() {
  const res = await fetch('https://api.ftcscout.org/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'query { eventsSearch(season: 2026, searchText: "Mexico", limit: 3) { code name } }',
    }),
  });
  if (!res.ok) throw new Error(`FTCScout HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  const count = json.data?.eventsSearch?.length ?? 0;
  console.log(`[PASS] FTCScout GraphQL accesible (200 OK, ${count} eventos de muestra)`);
}

function checkSiblingSchemaAlignment() {
  const schemaPath = path.resolve(ROOT, '../Naunarok/db/schema.sql');
  if (!fs.existsSync(schemaPath)) {
    console.log('[INFO] Repo hermano ../Naunarok no presente junto a este directorio; omitiendo chequeo cruzado.');
    return;
  }
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const requiredTables = [
    'match_scouting',
    'pit_scouting',
    'pit_photos',
    'timestone_rankings',
    'timestone_match_sims',
    'timestone_standings',
  ];
  for (const tbl of requiredTables) {
    if (!schemaSql.includes(tbl)) {
      throw new Error(`Falta tabla '${tbl}' en ../Naunarok/db/schema.sql`);
    }
  }
  console.log('[PASS] Alineación de esquema SQL con ../Naunarok/db/schema.sql verificada (6 tablas)');
}

async function main() {
  loadEnvLocal();
  await checkNeonPostgres();
  await checkFTCScout();
  checkSiblingSchemaAlignment();
  console.log('\nVERIFY_SYSTEM_OK');
}

main().catch((err) => {
  console.error('[FAIL]', err.message || err);
  process.exit(1);
});
