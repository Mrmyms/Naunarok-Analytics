'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  GitCompare,
  MessageSquare,
  X,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import {
  getTeamAutoOpr,
  getTeamDisplayName,
  getTeamEpa,
  getTeamNpOpr,
  getTeamRecord,
  getTeamReliability,
  getTeamTeleOpr,
} from '@/lib/metrics';
import { detectRobotRole, PICK_TAG_META, type PickTag } from '@/lib/roles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PercentilePill } from '@/components/ui/percentile-pill';
import { cn } from '@/lib/cn';

const DIRECT_TAGS: readonly Exclude<PickTag, 'none'>[] = ['top', 'pick', 'avoid', 'drafted'];

export function TeamQuickPeekDrawer() {
  const {
    eventCode,
    season,
    myTeam,
    teamMap,
    classificationByTeam,
    picklistMap,
    upsertPicklist,
    quickPeekTeam,
    closeQuickPeek,
    announce,
  } = useBeyonder();

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (quickPeekTeam !== null) {
      prevFocusRef.current = document.activeElement as HTMLElement | null;
      requestAnimationFrame(() => closeBtnRef.current?.focus());
    } else if (prevFocusRef.current) {
      prevFocusRef.current.focus?.();
      prevFocusRef.current = null;
    }
  }, [quickPeekTeam]);

  useEffect(() => {
    if (quickPeekTeam === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeQuickPeek();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickPeekTeam, closeQuickPeek]);

  const team = quickPeekTeam !== null ? teamMap.get(quickPeekTeam) || null : null;
  const myTeamData = teamMap.get(myTeam) || null;

  const sparkline = useMemo(() => {
    if (!team || team.history.length < 2) return null;
    const pts = team.history.slice(-8);
    const vals = pts.map((m) => m.netScore);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1, max - min);
    const w = 260;
    const h = 44;
    const padX = 6;
    const padY = 6;
    const coords = pts.map((m, i) => {
      const x = padX + (i / (pts.length - 1)) * (w - padX * 2);
      const y = h - padY - ((m.netScore - min) / span) * (h - padY * 2);
      return { x, y, val: m.netScore, match: m.match };
    });
    const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    return { w, h, coords, path, min, max, latest: pts[pts.length - 1] };
  }, [team]);

  if (quickPeekTeam === null) return null;

  const seasonSuffix = season !== 2026 ? `?season=${season}` : '';
  const compareHref = `/e/${eventCode}/team/${quickPeekTeam}?compare=${myTeam}${season !== 2026 ? `&season=${season}` : ''}`;
  const dossierHref = `/e/${eventCode}/team/${quickPeekTeam}${seasonSuffix}`;

  const cls = team ? classificationByTeam.get(team.team) : null;
  const role = team ? detectRobotRole(team) : null;
  const myRole = myTeamData ? detectRobotRole(myTeamData).role : null;
  const pickEntry = picklistMap.get(quickPeekTeam);
  const activeTag = (pickEntry?.tag || 'none') as PickTag;

  const npOpr = getTeamNpOpr(team);
  const autoVal = getTeamAutoOpr(team) ?? (team ? team.autoAvg : null);
  const teleVal = getTeamTeleOpr(team) ?? (team ? team.teleAvg : null);
  const rel = getTeamReliability(team);
  const name = getTeamDisplayName(team);
  const photo = team?.pit?.photos?.[0];

  const hasAutoConflict = Boolean(
    team &&
      myTeamData &&
      team.team !== myTeam &&
      team.topStartPos &&
      team.topStartPos !== '—' &&
      myTeamData.topStartPos &&
      myTeamData.topStartPos !== '—' &&
      team.topStartPos === myTeamData.topStartPos
  );

  const hasRoleSynergy = Boolean(
    role &&
      myRole &&
      team?.team !== myTeam &&
      ((myRole === 'BALANCÍN' && (role.role === 'FLOR' || role.role === 'HÍBRIDO')) ||
        (myRole === 'FLOR' && (role.role === 'BALANCÍN' || role.role === 'HÍBRIDO')) ||
        (myRole === 'HÍBRIDO' && role.role !== 'BASE'))
  );

  const verdictParts: string[] = [];
  if (role) verdictParts.push(role.role);
  if (team?.topStartPos && team.topStartPos !== '—') verdictParts.push(`Zona ${team.topStartPos}`);
  if (rel !== null) verdictParts.push(`${rel.toFixed(0)}% Rel`);
  if (team && team.team !== myTeam) {
    if (hasAutoConflict) verdictParts.push(`Choque Auto vs #${myTeam}`);
    else if (hasRoleSynergy) verdictParts.push(`Sinergia alta con #${myTeam}`);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Vista rápida equipo #${quickPeekTeam}`}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]"
      onClick={closeQuickPeek}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'fixed bg-[#0E1018] border-[#343B59] shadow-2xl shadow-black/90 flex flex-col overflow-hidden',
          'inset-x-0 bottom-0 max-h-[88dvh] rounded-t-2xl border-t sheet-enter-up',
          'sm:inset-y-0 sm:right-0 sm:left-auto sm:w-full sm:max-w-md sm:max-h-none sm:rounded-none sm:border-t-0 sm:border-l sm:drawer-enter-right'
        )}
      >
        {/* Drag affordance on mobile */}
        <div className="sm:hidden flex justify-center pt-2 pb-1">
          <span className="h-1 w-10 rounded-full bg-[#343B59]" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#23283D] px-4 py-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xl font-black text-white tabular">
                #{quickPeekTeam}
              </span>
              {quickPeekTeam === myTeam && <Badge variant="purple">TÚ</Badge>}
              {cls && (
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-black tabular"
                  style={{ color: cls.tierColor, background: cls.tierBg }}
                >
                  {cls.tier} · {cls.score}
                </span>
              )}
              {role && (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                  style={{ color: role.color, background: role.bg }}
                >
                  {role.role}
                </span>
              )}
              {team && (
                <PercentilePill percentile={team.percentiles?.npOpr ?? team.percentiles?.epa} compact />
              )}
            </div>
            {name && <div className="mt-0.5 truncate text-xs font-semibold text-slate-300">{name}</div>}
            {team && (
              <div className="mt-0.5 text-[11px] text-slate-400 tabular">
                Rank #{team.ftcScout?.rank ?? team.toa?.rank ?? team.rank} · {getTeamRecord(team)} ·{' '}
                {team.matchesPlayed} scout
              </div>
            )}
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={closeQuickPeek}
            aria-label="Cerrar vista rápida"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1A1E2E] hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
          {!team ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No hay datos cargados para #{quickPeekTeam} en {eventCode}.
            </div>
          ) : (
            <>
              {/* Photo + 1-line Tactical Verdict */}
              <div className="flex items-center gap-3 rounded-xl border border-[#23283D] bg-[#131622] p-3">
                {photo ? (
                  <a
                    href={`/api/pit/photo?id=${encodeURIComponent(photo.photoId)}${
                      photo.eventCode ? `&event=${encodeURIComponent(photo.eventCode)}` : ''
                    }`}
                    target="_blank"
                    rel="noreferrer"
                    title="Abrir foto de Pit"
                    className="shrink-0 overflow-hidden rounded-lg border border-[#343B59] bg-[#090A0F] hover:border-purple-400 transition-colors"
                  >
                    <img
                      src={`/api/pit/photo?id=${encodeURIComponent(photo.photoId)}${
                        photo.eventCode ? `&event=${encodeURIComponent(photo.eventCode)}` : ''
                      }`}
                      alt={`Robot #${team.team}`}
                      width={64}
                      height={64}
                      className="h-16 w-16 object-cover"
                    />
                  </a>
                ) : (
                  <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-[#343B59] bg-[#090A0F]/60 text-slate-400">
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span className="mt-1 text-[9px] font-semibold">Sin foto</span>
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-200 leading-snug">
                    {verdictParts.join(' · ')}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasAutoConflict && (
                      <Badge variant="amber">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Choque Auto
                      </Badge>
                    )}
                    {hasRoleSynergy && !hasAutoConflict && (
                      <Badge variant="emerald">
                        <Check className="h-3 w-3" aria-hidden="true" /> Buen Match
                      </Badge>
                    )}
                    {team.matchesPlayed > 0 && team.foulsAvg > 15 && (
                      <Badge variant="rose">Faltas {team.foulsAvg.toFixed(1)}</Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* 4 Clean KPIs */}
              <div className="grid grid-cols-4 gap-2 text-center tabular">
                <div className="rounded-lg border border-[#23283D] bg-[#131622] px-2 py-2">
                  <div className="text-[10px] font-bold uppercase text-slate-400">npOPR</div>
                  <div className="mt-0.5 font-mono text-base font-black text-white">
                    {npOpr !== null ? npOpr.toFixed(1) : getTeamEpa(team).toFixed(1)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#23283D] bg-[#131622] px-2 py-2">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Auto</div>
                  <div className="mt-0.5 font-mono text-base font-bold text-slate-200">
                    {autoVal !== null ? autoVal.toFixed(1) : '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#23283D] bg-[#131622] px-2 py-2">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Tele</div>
                  <div className="mt-0.5 font-mono text-base font-bold text-slate-200">
                    {teleVal !== null ? teleVal.toFixed(1) : '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#23283D] bg-[#131622] px-2 py-2">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Rel%</div>
                  <div
                    className={cn(
                      'mt-0.5 font-mono text-base font-black',
                      rel === null
                        ? 'text-slate-400'
                        : rel < 70
                          ? 'text-amber-300'
                          : 'text-slate-100'
                    )}
                  >
                    {rel !== null ? `${rel.toFixed(0)}%` : '—'}
                  </div>
                </div>
              </div>

              {/* Mini Sparkline */}
              {sparkline && (
                <div className="rounded-xl border border-[#23283D] bg-[#131622] p-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] tabular">
                    <span className="font-bold uppercase tracking-wider text-slate-400">
                      Tendencia ({sparkline.coords.length} PJ)
                    </span>
                    <span className="font-mono text-slate-300">
                      Min {sparkline.min} · Max {sparkline.max} · Últ Q{sparkline.latest.match}:{' '}
                      <span className="font-bold text-white">{sparkline.latest.netScore}</span>
                    </span>
                  </div>
                  <svg
                    viewBox={`0 0 ${sparkline.w} ${sparkline.h}`}
                    className="h-11 w-full overflow-visible"
                    aria-hidden="true"
                  >
                    <path
                      d={sparkline.path}
                      fill="none"
                      stroke="#A855F7"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {sparkline.coords.map((c, idx) => (
                      <circle
                        key={c.match}
                        cx={c.x}
                        cy={c.y}
                        r={idx === sparkline.coords.length - 1 ? 3.5 : 2.3}
                        fill={idx === sparkline.coords.length - 1 ? '#F8FAFC' : '#A855F7'}
                      />
                    ))}
                  </svg>
                </div>
              )}

              {/* One-tap Picklist Tagging */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Picklist rápido
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {DIRECT_TAGS.map((tagKey) => {
                    const meta = PICK_TAG_META[tagKey];
                    const active = activeTag === tagKey;
                    return (
                      <button
                        key={tagKey}
                        type="button"
                        onClick={async () => {
                          const next = active ? 'none' : tagKey;
                          await upsertPicklist(team.team, { tag: next });
                          announce(`#${team.team} marcado como ${PICK_TAG_META[next].label}`);
                        }}
                        style={
                          active
                            ? { color: meta.color, borderColor: meta.border, background: meta.bg }
                            : undefined
                        }
                        className={cn(
                          'h-8 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer',
                          !active &&
                            'border-[#23283D] bg-[#131622] text-slate-300 hover:border-[#343B59] hover:text-white'
                        )}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Collaborative note & recent track notes */}
              {(pickEntry?.notes || team.notes.length > 0) && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Notas recientes
                  </div>

                  {pickEntry?.notes && (
                    <div className="rounded-lg border border-purple-500/35 bg-purple-500/10 p-2.5 text-xs text-slate-200 flex items-start gap-2">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-purple-300 mt-0.5" aria-hidden="true" />
                      <div className="min-w-0">
                        <div>{pickEntry.notes}</div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          Nota táctica · {pickEntry.updatedBy}
                        </div>
                      </div>
                    </div>
                  )}

                  {team.notes.slice(0, 2).map((n, i) => (
                    <div
                      key={`${n.match}-${i}`}
                      className="rounded-lg border border-[#23283D] bg-[#131622] p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <Link
                          href={`/e/${eventCode}/match/${n.match}${seasonSuffix}`}
                          onClick={closeQuickPeek}
                          className="font-mono text-slate-200 hover:text-purple-300 hover:underline"
                        >
                          Q{n.match} · {n.alliance}
                        </Link>
                        <span className="text-slate-400">{n.status}</span>
                      </div>
                      {n.note && <p className="text-slate-300 leading-snug">{n.note}</p>}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 border-t border-[#23283D] bg-[#090A0F]/90 p-3.5">
          {team && team.team !== myTeam && (
            <Link href={compareHref} onClick={closeQuickPeek} className="flex-1">
              <Button variant="secondary" size="md" className="w-full">
                <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                Comparar vs #{myTeam}
              </Button>
            </Link>
          )}
          <Link href={dossierHref} onClick={closeQuickPeek} className="flex-1">
            <Button variant="primary" size="md" className="w-full">
              Dossier Completo
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
