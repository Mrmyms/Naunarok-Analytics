import { NextResponse } from 'next/server';
import {
  fetchPicklistFromDb,
  normalizeEventCode,
  reorderPicklistInDb,
  resetPicklistDraftedInDb,
  seedPicklistInDb,
  upsertPicklistEntry,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const eventCode = normalizeEventCode(searchParams.get('event') || 'MXTLQ') || 'MXTLQ';
    const entries = await fetchPicklistFromDb(eventCode);
    return NextResponse.json({ success: true, eventCode, entries });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Error leyendo picklist en Neon' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const eventCode = normalizeEventCode(body?.eventCode || body?.event || '') || 'MXTLQ';
    const updatedBy = String(body?.updatedBy || 'Equipo').trim().slice(0, 60) || 'Equipo';
    const action = String(body?.action || 'upsert');

    if (action === 'reorder') {
      const orderedTeams = Array.isArray(body?.orderedTeams) ? body.orderedTeams.map(Number) : [];
      await reorderPicklistInDb({ eventCode, orderedTeams, updatedBy });
      const entries = await fetchPicklistFromDb(eventCode);
      return NextResponse.json({ success: true, eventCode, entries });
    }

    if (action === 'bulk_seed') {
      const seedEntries = Array.isArray(body?.entries) ? body.entries : [];
      await seedPicklistInDb({ eventCode, entries: seedEntries, updatedBy });
      const entries = await fetchPicklistFromDb(eventCode);
      return NextResponse.json({ success: true, eventCode, entries });
    }

    if (action === 'reset_drafted') {
      await resetPicklistDraftedInDb(eventCode, updatedBy);
      const entries = await fetchPicklistFromDb(eventCode);
      return NextResponse.json({ success: true, eventCode, entries });
    }

    const teamNumber = Number(body?.teamNumber);
    if (!Number.isFinite(teamNumber) || teamNumber <= 0) {
      return NextResponse.json({ success: false, error: 'Número de equipo inválido' }, { status: 400 });
    }

    const saved = await upsertPicklistEntry({
      eventCode,
      teamNumber,
      tag: body?.tag,
      rankOrder: body?.rankOrder,
      notes: body?.notes,
      updatedBy,
    });
    const entries = await fetchPicklistFromDb(eventCode);
    return NextResponse.json({ success: true, eventCode, entry: saved, entries });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Error guardando picklist en Neon' },
      { status: 500 }
    );
  }
}
