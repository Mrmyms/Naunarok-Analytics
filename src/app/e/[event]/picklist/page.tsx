'use client';

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  EyeOff,
  GripVertical,
  ListChecks,
  MessageSquare,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Undo2,
  UserCheck,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import { findBestPartners } from '@/lib/allianceMatcher';
import {
  getTeamDisplayName,
  getTeamEpa,
  getTeamNpOpr,
  getTeamReliability,
} from '@/lib/metrics';
import { detectRobotRole, type PickTag } from '@/lib/roles';
import type { PicklistEntry, TeamAnalytics } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

function computeSynergyBadge(myT: TeamAnalytics | undefined, cand: TeamAnalytics | undefined) {
  if (!myT || !cand) return null;
  const myRole = detectRobotRole(myT).role;
  const cRole = detectRobotRole(cand).role;
  const hasConflict =
    myT.topStartPos &&
    myT.topStartPos !== '—' &&
    cand.topStartPos &&
    cand.topStartPos !== '—' &&
    myT.topStartPos === cand.topStartPos;

  if (hasConflict) {
    return { label: `Zona ${cand.topStartPos}`, tone: 'amber' as const, conflict: true };
  }
  if (
    (myRole === 'BALANCÍN' && (cRole === 'FLOR' || cRole === 'HÍBRIDO')) ||
    (myRole === 'FLOR' && (cRole === 'BALANCÍN' || cRole === 'HÍBRIDO')) ||
    (myRole === 'HÍBRIDO' && cRole !== 'BASE')
  ) {
    return { label: `Sinergia ${cRole}`, tone: 'emerald' as const, conflict: false, match: true };
  }
  return { label: cRole, tone: 'default' as const, conflict: false, match: false };
}

function SortablePickRow({
  entry,
  index,
  totalCount,
  eventCode,
  team,
  myTeamData,
  tierLabel,
  tierColor,
  tierBg,
  onTagChange,
  onNoteSave,
  onMove,
  onOpenQuickPeek,
  allianceMode,
}: {
  entry: PicklistEntry;
  index: number;
  totalCount: number;
  eventCode: string;
  team: TeamAnalytics | undefined;
  myTeamData: TeamAnalytics | undefined;
  tierLabel?: string;
  tierColor?: string;
  tierBg?: string;
  onTagChange: (teamNum: number, tag: PickTag) => void;
  onNoteSave: (teamNum: number, notes: string) => void;
  onMove: (index: number, delta: -1 | 1) => void;
  onOpenQuickPeek: (teamNum: number) => void;
  allianceMode: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: entry.teamNumber,
  });

  const [noteVal, setNoteVal] = useState(entry.notes);
  const [editingNote, setEditingNote] = useState(false);

  useEffect(() => {
    if (!editingNote) {
      setNoteVal(entry.notes);
    }
  }, [entry.notes, editingNote]);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isDrafted = entry.tag === 'drafted';
  const npOpr = getTeamNpOpr(team);
  const rel = getTeamReliability(team);
  const synergy = computeSynergyBadge(myTeamData, team);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'rounded-xl border bg-[#0E1018] p-3 transition-colors',
        isDragging ? 'z-30 border-purple-400 bg-[#1A1E2E] shadow-xl' : 'border-[#23283D]',
        isDrafted && 'opacity-50 bg-[#090A0F]'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Arrastrar equipo #${entry.teamNumber} para reordenar`}
            className="touch-none cursor-grab active:cursor-grabbing rounded-md p-1.5 text-slate-500 hover:bg-[#1A1E2E] hover:text-slate-200"
            title="Arrastrar para reordenar"
          >
            <GripVertical className="h-4 w-4" />
          </button>

          {/* Single-pointer / keyboard reorder controls (WCAG 2.5.7) */}
          <div className="flex flex-col -my-1">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMove(index, -1)}
              aria-label={`Subir equipo #${entry.teamNumber}`}
              className="rounded p-0.5 text-slate-500 hover:bg-[#1A1E2E] hover:text-white disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={index >= totalCount - 1}
              onClick={() => onMove(index, 1)}
              aria-label={`Bajar equipo #${entry.teamNumber}`}
              className="rounded p-0.5 text-slate-500 hover:bg-[#1A1E2E] hover:text-white disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronDown className="h-3 w-3" />
            </button>
          </div>

          <span className="w-6 font-mono text-xs font-black text-purple-300 tabular">
            #{index + 1}
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenQuickPeek(entry.teamNumber)}
                className={cn(
                  'font-mono text-sm font-black text-white hover:text-purple-300 cursor-pointer',
                  isDrafted && 'line-through'
                )}
              >
                #{entry.teamNumber}
              </button>
              {tierLabel && (
                <span
                  className="rounded px-1.5 py-0.5 text-[10px] font-black"
                  style={{ color: tierColor, background: tierBg }}
                >
                  {tierLabel}
                </span>
              )}
              {synergy && (
                <Badge variant={synergy.tone}>
                  {synergy.conflict && <AlertTriangle className="h-2.5 w-2.5" />}
                  {synergy.match && <Check className="h-2.5 w-2.5" />}
                  {synergy.label}
                </Badge>
              )}
            </div>
            {getTeamDisplayName(team) && (
              <div className="truncate text-[11px] text-slate-400 max-w-[200px]">
                {getTeamDisplayName(team)}
              </div>
            )}
          </div>
        </div>

        {/* Metrics + Controls */}
        <div className="flex flex-wrap items-center gap-2 tabular">
          <div className="hidden sm:flex items-center gap-3 mr-2 text-right text-xs">
            <div>
              <div className="text-[9px] text-slate-400">npOPR</div>
              <div className="font-mono font-bold text-sky-300">
                {npOpr !== null ? npOpr.toFixed(1) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-400">Rel%</div>
              <div className="font-mono font-bold text-emerald-400">
                {rel !== null ? `${rel.toFixed(0)}%` : '—'}
              </div>
            </div>
          </div>

          <select
            aria-label={`Etiqueta para equipo #${entry.teamNumber}`}
            value={entry.tag}
            onChange={(e) => onTagChange(entry.teamNumber, e.target.value as PickTag)}
            className="h-8 rounded-lg border border-[#23283D] bg-[#131622] px-2 text-xs font-bold text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <option value="top" className="bg-[#131622] text-slate-200">TOP</option>
            <option value="pick" className="bg-[#131622] text-slate-200">PICK</option>
            <option value="avoid" className="bg-[#131622] text-slate-200">EVITAR</option>
            <option value="drafted" className="bg-[#131622] text-slate-200">DRAFTED</option>
            <option value="none" className="bg-[#131622] text-slate-200">Quitar</option>
          </select>

          <Button
            variant={isDrafted ? 'secondary' : 'danger'}
            size={allianceMode ? 'md' : 'sm'}
            onClick={() => onTagChange(entry.teamNumber, isDrafted ? 'pick' : 'drafted')}
          >
            {isDrafted ? 'Restaurar' : 'Drafted'}
          </Button>
        </div>
      </div>

      {/* Inline Notes */}
      <div className="mt-2 pl-9">
        {editingNote ? (
          <div className="flex items-center gap-2">
            <input
              autoFocus
              aria-label={`Nota para equipo #${entry.teamNumber}`}
              value={noteVal}
              onChange={(e) => setNoteVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onNoteSave(entry.teamNumber, noteVal);
                  setEditingNote(false);
                }
                if (e.key === 'Escape') {
                  setNoteVal(entry.notes);
                  setEditingNote(false);
                }
              }}
              placeholder="Nota…"
              className="h-7 flex-1 rounded border border-purple-500/40 bg-[#131622] px-2 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            />
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                onNoteSave(entry.teamNumber, noteVal);
                setEditingNote(false);
              }}
            >
              Guardar
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setNoteVal(entry.notes);
              setEditingNote(true);
            }}
            className="text-left text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            {entry.notes ? (
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="h-3 w-3 shrink-0 text-purple-400" aria-hidden="true" />
                <span>{entry.notes}</span>
                <span className="text-slate-600">({entry.updatedBy})</span>
              </span>
            ) : (
              <span className="text-slate-500">+ Nota…</span>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

export default function PicklistWarRoomPage() {
  const {
    eventCode,
    payload,
    loading,
    myTeam,
    strategistName,
    setStrategistName,
    teamMap,
    classificationByTeam,
    picklistEntries,
    picklistMap,
    picklistSaving,
    upsertPicklist,
    reorderPicklist,
    seedPicklist,
    resetDrafted,
    openQuickPeek,
    announce,
  } = useBeyonder();

  const [allianceMode, setAllianceMode] = useState(false);
  const [poolSearch, setPoolSearch] = useState('');
  const [poolSort, setPoolSort] = useState<'opr' | 'synergy'>('opr');
  const deferredPoolSearch = useDeferredValue(poolSearch);
  const [copied, setCopied] = useState(false);
  const [confirmSeed, setConfirmSeed] = useState(false);
  const [undoToast, setUndoToast] = useState<{
    teamNumber: number;
    prevTag: PickTag;
    prevOrder: number;
    label: string;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  );

  const myTeamData = teamMap.get(myTeam);

  const standingsMap = useMemo(() => {
    const m = new Map<number, { rankProyectado: number; probTop4Pct: number }>();
    for (const s of payload?.timestone?.standings || []) {
      m.set(s.team, { rankProyectado: s.rankProyectado, probTop4Pct: s.probTop4Pct });
    }
    return m;
  }, [payload?.timestone?.standings]);

  const synergyByTeam = useMemo(() => {
    const map = new Map<number, { score: number; hasAutoCollision: boolean; tierLabel: string }>();
    if (!myTeamData || !payload?.teams?.length) return map;
    const pickTagsRec: Record<number, PickTag> = {};
    for (const [k, v] of picklistMap.entries()) {
      pickTagsRec[k] = v.tag as PickTag;
    }
    const recs = findBestPartners({
      captain: myTeamData,
      allTeams: payload.teams,
      mode: 'balanced',
      pickTags: pickTagsRec,
      excludeDrafted: false,
      excludeAvoid: false,
    });
    for (const r of recs) {
      map.set(r.team.team, {
        score: r.compatibilityScore,
        hasAutoCollision: r.hasAutoCollision,
        tierLabel: r.tierLabel,
      });
    }
    return map;
  }, [myTeamData, payload?.teams, picklistMap]);

  const orderedPicklist = useMemo(() => {
    return picklistEntries
      .filter((e) => e.tag !== 'none')
      .filter((e) => (allianceMode ? e.tag !== 'drafted' : true))
      .sort((a, b) => a.rankOrder - b.rankOrder);
  }, [picklistEntries, allianceMode]);

  const draftedCount = useMemo(
    () => picklistEntries.filter((e) => e.tag === 'drafted').length,
    [picklistEntries]
  );

  const availablePool = useMemo(() => {
    const q = deferredPoolSearch.trim().toLowerCase();
    return (payload?.teams || [])
      .filter((t) => {
        const entry = picklistMap.get(t.team);
        if (entry && entry.tag !== 'none') return false;
        if (q) {
          const name = getTeamDisplayName(t).toLowerCase();
          if (!String(t.team).includes(q) && !name.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (poolSort === 'synergy' && myTeamData) {
          const sa = synergyByTeam.get(a.team)?.score ?? 0;
          const sb = synergyByTeam.get(b.team)?.score ?? 0;
          if (Math.abs(sb - sa) > 0.05) return sb - sa;
        }
        return (getTeamNpOpr(b) ?? getTeamEpa(b)) - (getTeamNpOpr(a) ?? getTeamEpa(a));
      });
  }, [payload?.teams, picklistMap, deferredPoolSearch, poolSort, myTeamData, synergyByTeam]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = orderedPicklist.map((e) => e.teamNumber);
    const oldIndex = ids.indexOf(Number(active.id));
    const newIndex = ids.indexOf(Number(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(ids, oldIndex, newIndex);
    await reorderPicklist(reordered);
    announce(`Orden actualizado en Neon`);
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= orderedPicklist.length) return;
    const ids = orderedPicklist.map((e) => e.teamNumber);
    const reordered = arrayMove(ids, index, nextIdx);
    await reorderPicklist(reordered);
    announce(`Equipo movido a posición ${nextIdx + 1}`);
  };

  const handleTagWithUndo = async (teamNum: number, nextTag: PickTag) => {
    const existing = picklistMap.get(teamNum);
    const prevTag = (existing?.tag || 'none') as PickTag;
    const prevOrder = existing?.rankOrder ?? orderedPicklist.length + 1;

    await upsertPicklist(teamNum, { tag: nextTag });

    if ((nextTag === 'drafted' || nextTag === 'none') && prevTag !== nextTag) {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      setUndoToast({
        teamNumber: teamNum,
        prevTag,
        prevOrder,
        label: nextTag === 'drafted' ? `#${teamNum} marcado Drafted` : `#${teamNum} quitado`,
      });
      undoTimerRef.current = setTimeout(() => setUndoToast(null), 5000);
    }
  };

  const handleAutoSeedTop16 = async () => {
    if (orderedPicklist.length > 0 && !confirmSeed) {
      setConfirmSeed(true);
      setTimeout(() => setConfirmSeed(false), 5000);
      return;
    }
    setConfirmSeed(false);
    const top16 = [...(payload?.teams || [])]
      .filter((t) => t.team !== myTeam)
      .sort((a, b) => {
        const sa = classificationByTeam.get(a.team)?.score ?? 0;
        const sb = classificationByTeam.get(b.team)?.score ?? 0;
        return sb - sa;
      })
      .slice(0, 16)
      .map((t, idx) => ({
        teamNumber: t.team,
        tag: (idx < 4 ? 'top' : 'pick') as PickTag,
        rankOrder: idx + 1,
      }));
    await seedPicklist(top16);
  };

  const copyFormattedPicklist = async () => {
    const lines = orderedPicklist
      .filter((e) => e.tag !== 'drafted' && e.tag !== 'avoid')
      .map((e, i) => {
        const t = teamMap.get(e.teamNumber);
        const opr = getTeamNpOpr(t);
        const name = getTeamDisplayName(t);
        return `${i + 1}. #${e.teamNumber}${name ? ` (${name})` : ''} — ${e.tag.toUpperCase()}${opr !== null ? ` · npOPR ${opr.toFixed(1)}` : ''}${e.notes ? ` · ${e.notes}` : ''}`;
      });
    const text = `THE BEYONDER Picklist (${eventCode}) — Equipo #${myTeam}\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      announce('Picklist copiado al portapapeles');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (loading && !payload) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Header & War Room Controls */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ListChecks className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
            Picklist · {eventCode}
          </h1>
          <Badge variant={picklistSaving ? 'amber' : 'emerald'}>
            {picklistSaving ? 'Guardando…' : 'Live'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#23283D] bg-[#131622] px-2.5 h-8 focus-within:ring-2 focus-within:ring-purple-400">
            <UserCheck className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />
            <input
              aria-label="Tu nombre"
              value={strategistName}
              onChange={(e) => setStrategistName(e.target.value)}
              placeholder="Tu nombre…"
              className="w-28 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <Button
            variant={allianceMode ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setAllianceMode((v) => !v)}
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            {allianceMode ? 'Selección: ON' : 'Selección'}
          </Button>

          <Button
            variant={confirmSeed ? 'danger' : 'secondary'}
            size="sm"
            onClick={handleAutoSeedTop16}
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            {confirmSeed ? '¿Reemplazar orden?' : 'Auto Top 16'}
          </Button>

          {draftedCount > 0 && (
            <Button variant="ghost" size="sm" onClick={resetDrafted}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restaurar ({draftedCount})
            </Button>
          )}

          <Button variant="cyan" size="sm" onClick={copyFormattedPicklist}>
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? 'Copiado' : 'Copiar'}
          </Button>

          <Button variant="ghost" size="sm" onClick={() => window.print()} title="Imprimir hoja de selección">
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Imprimir</span>
          </Button>
        </div>
      </div>

      {/* 2-Column War Room */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Ordered Picklist */}
        <div className="lg:col-span-7 space-y-2.5">
          <Card>
            <CardHeader>
              <CardTitle>
                Picklist ({orderedPicklist.length})
              </CardTitle>
              <span className="text-[11px] text-slate-400">
                vs #{myTeam}
              </span>
            </CardHeader>
            <CardContent className="space-y-2">
              {orderedPicklist.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 space-y-2">
                  <p>Picklist vacío.</p>
                  <Button variant="primary" size="sm" onClick={handleAutoSeedTop16}>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Auto Top 16
                  </Button>
                </div>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={orderedPicklist.map((e) => e.teamNumber)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2">
                      {orderedPicklist.map((entry, idx) => {
                        const t = teamMap.get(entry.teamNumber);
                        const cls = classificationByTeam.get(entry.teamNumber);
                        return (
                          <SortablePickRow
                            key={entry.teamNumber}
                            entry={entry}
                            index={idx}
                            totalCount={orderedPicklist.length}
                            eventCode={eventCode}
                            team={t}
                            myTeamData={myTeamData}
                            tierLabel={cls ? `${cls.tier}` : undefined}
                            tierColor={cls?.tierColor}
                            tierBg={cls?.tierBg}
                            allianceMode={allianceMode}
                            onTagChange={handleTagWithUndo}
                            onNoteSave={(teamNum, notes) => upsertPicklist(teamNum, { notes })}
                            onMove={handleMove}
                            onOpenQuickPeek={openQuickPeek}
                          />
                        );
                      })}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Available Pool */}
        <div className="lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Disponibles ({availablePool.length})</CardTitle>
              <div className="inline-flex rounded-lg border border-[#23283D] bg-[#131622] p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPoolSort('opr')}
                  className={cn(
                    'rounded-md px-2 py-1 cursor-pointer transition-colors',
                    poolSort === 'opr' ? 'bg-purple-500/20 text-purple-200' : 'text-slate-400 hover:text-white'
                  )}
                >
                  npOPR
                </button>
                <button
                  type="button"
                  onClick={() => setPoolSort('synergy')}
                  className={cn(
                    'rounded-md px-2 py-1 cursor-pointer transition-colors',
                    poolSort === 'synergy' ? 'bg-purple-500/20 text-purple-200' : 'text-slate-400 hover:text-white'
                  )}
                >
                  Sinergia #{myTeam}
                </button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  enterKeyHint="search"
                  aria-label="Buscar equipo disponible para agregar al picklist"
                  value={poolSearch}
                  onChange={(e) => setPoolSearch(e.target.value)}
                  placeholder="Buscar equipo…"
                  className="h-9 w-full rounded-lg border border-[#23283D] bg-[#131622] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-purple-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                />
              </div>

              <div className="max-h-[65vh] overflow-y-auto overscroll-contain divide-y divide-[#23283D]/60 rounded-xl border border-[#23283D] bg-[#090A0F]/50">
                {availablePool.map((t) => {
                  const cls = classificationByTeam.get(t.team);
                  const npOpr = getTeamNpOpr(t);
                  const synergy = computeSynergyBadge(myTeamData, t);
                  const synScore = synergyByTeam.get(t.team);
                  const standing = standingsMap.get(t.team);
                  const likelyCaptain =
                    standing && (standing.rankProyectado <= 4 || standing.probTop4Pct >= 65);
                  return (
                    <div
                      key={t.team}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[#131622]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openQuickPeek(t.team)}
                            className="font-mono text-xs font-black text-white hover:text-purple-300 cursor-pointer"
                          >
                            #{t.team}
                          </button>
                          {cls && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-black"
                              style={{ color: cls.tierColor, background: cls.tierBg }}
                            >
                              {cls.tier}
                            </span>
                          )}
                          <span className="font-mono text-[11px] font-bold text-slate-200 tabular">
                            {npOpr !== null ? npOpr.toFixed(1) : getTeamEpa(t).toFixed(1)}
                          </span>
                          {synScore && (
                            <span className="rounded border border-purple-500/35 bg-purple-500/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-purple-200 tabular">
                              {synScore.score.toFixed(0)}%
                            </span>
                          )}
                          {likelyCaptain && (
                            <span
                              title={`Proyectado #${standing.rankProyectado} (${standing.probTop4Pct.toFixed(0)}% Top 4)`}
                              className="rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
                            >
                              Top4
                            </span>
                          )}
                          {synergy && (
                            <Badge variant={synergy.tone}>
                              {synergy.conflict && <AlertTriangle className="h-2.5 w-2.5" />}
                              {synergy.match && <Check className="h-2.5 w-2.5" />}
                              {synergy.label}
                            </Badge>
                          )}
                        </div>
                        {getTeamDisplayName(t) && (
                          <div className="truncate text-[11px] text-slate-400 max-w-[180px]">
                            {getTeamDisplayName(t)}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            upsertPicklist(t.team, {
                              tag: 'pick',
                              rankOrder: orderedPicklist.length + 1,
                            })
                          }
                        >
                          <Plus className="h-3.5 w-3.5" /> Pick
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleTagWithUndo(t.team, 'drafted')}
                          title="Marcar como ya elegido por otra alianza"
                        >
                          Drafted
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Undo Toast */}
      {undoToast && (
        <div
          role="status"
          className="no-print fixed bottom-18 md:bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-xl border border-[#343B59] bg-[#0E1018]/95 backdrop-blur-md px-4 py-2.5 text-xs shadow-2xl"
        >
          <span className="font-semibold text-slate-200">{undoToast.label}</span>
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              const t = undoToast;
              setUndoToast(null);
              await upsertPicklist(t.teamNumber, {
                tag: t.prevTag,
                rankOrder: t.prevOrder,
              });
            }}
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Deshacer
          </Button>
        </div>
      )}

      {/* Clean 1-page Print View */}
      <div className="hidden print-only space-y-3 text-black">
        <div className="flex items-baseline justify-between border-b border-slate-300 pb-2">
          <h2 className="text-lg font-black">
            THE BEYONDER · Picklist {eventCode} (Equipo #{myTeam})
          </h2>
          <span className="text-xs text-slate-600">
            {orderedPicklist.filter((e) => e.tag !== 'drafted' && e.tag !== 'avoid').length} disponibles
          </span>
        </div>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-400 text-left">
              <th className="py-1.5 pr-2">#</th>
              <th className="py-1.5 pr-2">Equipo</th>
              <th className="py-1.5 pr-2">Tag</th>
              <th className="py-1.5 pr-2">Rol / Zona</th>
              <th className="py-1.5 pr-2 text-right">npOPR</th>
              <th className="py-1.5 pr-2 text-right">Rel%</th>
              <th className="py-1.5">Notas</th>
            </tr>
          </thead>
          <tbody>
            {orderedPicklist
              .filter((e) => e.tag !== 'drafted' && e.tag !== 'avoid')
              .map((entry, idx) => {
                const t = teamMap.get(entry.teamNumber);
                const opr = getTeamNpOpr(t);
                const rel = getTeamReliability(t);
                const role = t ? detectRobotRole(t).role : '—';
                return (
                  <tr key={entry.teamNumber} className="border-b border-slate-200">
                    <td className="py-1 pr-2 font-mono font-bold">{idx + 1}</td>
                    <td className="py-1 pr-2 font-mono font-bold">
                      #{entry.teamNumber} {getTeamDisplayName(t) ? `— ${getTeamDisplayName(t)}` : ''}
                    </td>
                    <td className="py-1 pr-2 uppercase font-bold">{entry.tag}</td>
                    <td className="py-1 pr-2">
                      {role} · Zona {t?.topStartPos || '—'}
                    </td>
                    <td className="py-1 pr-2 text-right font-mono">
                      {opr !== null ? opr.toFixed(1) : '—'}
                    </td>
                    <td className="py-1 pr-2 text-right font-mono">
                      {rel !== null ? `${rel.toFixed(0)}%` : '—'}
                    </td>
                    <td className="py-1">{entry.notes || '—'}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
