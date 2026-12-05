'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';
import type { TeamAnalytics } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PitComparePanel({
  left,
  right,
}: {
  left: TeamAnalytics;
  right: TeamAnalytics;
}) {
  const lp = left.pit;
  const rp = right.pit;

  if (!lp && !rp) return null;

  const rows: { label: string; l: string; r: string }[] = [
    { label: 'Chasis', l: lp?.chassisType || '—', r: rp?.chassisType || '—' },
    {
      label: 'Peso',
      l: lp?.weightLb !== null && lp?.weightLb !== undefined ? `${lp.weightLb} lb` : '—',
      r: rp?.weightLb !== null && rp?.weightLb !== undefined ? `${rp.weightLb} lb` : '—',
    },
    { label: 'Intake', l: lp?.intakeType || '—', r: rp?.intakeType || '—' },
    { label: 'Capacidad', l: lp?.capacity || '—', r: rp?.capacity || '—' },
    { label: 'Mecanismo Hive', l: lp?.hiveMech || '—', r: rp?.hiveMech || '—' },
    { label: 'Mecanismo Flor', l: lp?.flowerMech || '—', r: rp?.flowerMech || '—' },
    { label: 'Lado Auto', l: lp?.autoSide || '—', r: rp?.autoSide || '—' },
    {
      label: 'Auto Est.',
      l: lp ? `${lp.claimedAutoPoints} pts` : '—',
      r: rp ? `${rp.claimedAutoPoints} pts` : '—',
    },
    { label: 'Horas Drivers', l: lp?.driverHours || '—', r: rp?.driverHours || '—' },
    { label: 'Rol Declarado', l: lp?.preferredRole || '—', r: rp?.preferredRole || '—' },
    {
      label: 'Fotos',
      l: lp ? `${lp.photos.length}` : '0',
      r: rp ? `${rp.photos.length}` : '0',
    },
  ];

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Pit Comparativa</CardTitle>
        <span className="text-[11px] font-extrabold text-slate-400 tabular">
          #{left.team} vs #{right.team}
        </span>
      </CardHeader>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs tabular">
          <thead className="border-b border-[#23283D] bg-[#090A0F]/70 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="px-3.5 py-2 text-left">Especificación</th>
              <th className="px-3.5 py-2 text-left text-rose-300">#{left.team}</th>
              <th className="px-3.5 py-2 text-left text-sky-300">#{right.team}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#23283D]/60">
            {rows.map((row) => (
              <tr key={row.label} className="hover:bg-[#131622]">
                <td className="px-3.5 py-2 font-bold text-slate-400">{row.label}</td>
                <td className={row.l === '—' ? 'px-3.5 py-2 text-slate-500' : 'px-3.5 py-2 text-slate-100'}>
                  {row.l}
                </td>
                <td className={row.r === '—' ? 'px-3.5 py-2 text-slate-500' : 'px-3.5 py-2 text-slate-100'}>
                  {row.r}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function TeamPitCard({ team }: { team: TeamAnalytics }) {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const pit = team.pit;

  if (!pit) {
    return (
      <Card className="border-dashed p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="text-sm font-bold text-slate-200">Pit · #{team.team}</div>
          <div className="mt-1 text-xs text-slate-400">Sin ficha de Pit.</div>
        </div>
      </Card>
    );
  }

  const photos = pit.photos || [];
  const activePhoto = lightboxIdx !== null ? photos[lightboxIdx] || null : null;
  const overWeight = pit.weightLb !== null && pit.weightLb > 42;

  return (
    <>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>
              Pit · #{team.team}
              {pit.teamName ? ` — ${pit.teamName}` : ''}
            </CardTitle>
            <div className="mt-0.5 text-[11px] text-slate-400 tabular">
              Scout: <strong className="text-slate-200">{pit.scouter || '—'}</strong>
              {pit.timestamp ? ` • ${pit.timestamp}` : ''}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pit.preferredRole && <Badge variant="purple">{pit.preferredRole}</Badge>}
            <Badge variant={photos.length > 0 ? 'cyan' : 'default'}>
              {photos.length} foto{photos.length === 1 ? '' : 's'}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">

        {/* Galería de Fotos */}
        {photos.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.6px',
                color: 'var(--bey-cyan)',
              }}
            >
              Fotos
            </div>
            <div className="pit-photo-grid">
              {photos.map((photo, idx) => {
                const src = `/api/pit/photo?id=${encodeURIComponent(photo.photoId)}${
                  photo.eventCode ? `&event=${encodeURIComponent(photo.eventCode)}` : ''
                }`;
                return (
                  <button
                    key={photo.photoId}
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    style={{
                      background: 'var(--bg-carbon)',
                      border: '1px solid var(--border-steel)',
                      borderRadius: '6px',
                      overflow: 'hidden',
                      padding: 0,
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <div style={{ position: 'relative', width: '100%', height: '132px', background: '#090A0F' }}>
                      <img
                        src={src}
                        alt={`#${team.team} ${photo.caption || `Foto ${idx + 1}`}`}
                        loading="lazy"
                        className="outline outline-1 -outline-offset-1 outline-white/10"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                      {photo.sizeBytes > 0 && (
                        <span
                          className="tabular"
                          style={{
                            position: 'absolute',
                            bottom: '6px',
                            right: '6px',
                            background: 'rgba(9, 10, 15, 0.85)',
                            border: '1px solid var(--border-steel)',
                            borderRadius: '3px',
                            padding: '2px 5px',
                            fontSize: '9.5px',
                            fontWeight: 700,
                            color: 'var(--accent-amber)',
                          }}
                        >
                          {formatBytes(photo.sizeBytes)}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        padding: '7px 9px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '6px',
                        width: '100%',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          color: 'var(--text-white)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {photo.caption || `Foto ${idx + 1}`}
                      </span>
                      <span style={{ fontSize: '10px', color: 'var(--bey-cyan)', fontWeight: 800 }}>↗</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3 Grupos Estructurados de Especificaciones */}
        <div className="pit-spec-grid">
          {/* Grupo 1: Hardware & Mecánica */}
          <div
            style={{
              background: 'var(--bg-carbon)',
              border: '1px solid var(--border-steel)',
              borderRadius: '6px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--accent-amber)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Hardware &amp; Mecánica
            </div>
            <div className="tabular" style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Chasis</span>
                <strong style={{ color: 'var(--text-white)' }}>{pit.chassisType || '—'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Peso</span>
                <strong style={{ color: overWeight ? 'var(--rag-coral)' : 'var(--text-white)' }}>
                  {pit.weightLb !== null ? `${pit.weightLb} lb` : '—'}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Intake</span>
                <strong style={{ color: 'var(--text-white)', textAlign: 'right' }}>{pit.intakeType || '—'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Capacidad</span>
                <strong style={{ color: 'var(--text-white)', textAlign: 'right' }}>{pit.capacity || '—'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Hive</span>
                <strong style={{ color: '#60A5FA', textAlign: 'right' }}>{pit.hiveMech || '—'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Flor</span>
                <strong style={{ color: '#FB7185', textAlign: 'right' }}>{pit.flowerMech || '—'}</strong>
              </div>
            </div>
          </div>

          {/* Grupo 2: Autónomo & Software */}
          <div
            style={{
              background: 'var(--bg-carbon)',
              border: '1px solid var(--border-steel)',
              borderRadius: '6px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--bey-cyan)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Autónomo &amp; Software
            </div>
            <div className="tabular" style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Lado preferido</span>
                <strong style={{ color: 'var(--text-white)' }}>{pit.autoSide || '—'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Auto Est. vs Real</span>
                <strong style={{ color: 'var(--bey-cyan)' }}>
                  {pit.claimedAutoPoints} pts
                  {team.matchesPlayed > 0 ? ` / ${team.autoAvg.toFixed(1)} real` : ''}
                </strong>
              </div>
            </div>

            <div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '4px' }}>
                Rutinas de Autónomo
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {pit.autoRoutines.length === 0 ? (
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>—</span>
                ) : (
                  pit.autoRoutines.map((r) => (
                    <span
                      key={r}
                      style={{
                        background: 'rgba(56, 189, 248, 0.12)',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        color: '#7DD3FC',
                        borderRadius: '3px',
                        padding: '2px 6px',
                        fontSize: '10px',
                        fontWeight: 700,
                      }}
                    >
                      {r}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '4px' }}>
                Sensores y Visión
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {pit.sensorsVision.length === 0 ? (
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>—</span>
                ) : (
                  pit.sensorsVision.map((s) => (
                    <span
                      key={s}
                      style={{
                        background: 'rgba(168, 85, 247, 0.14)',
                        border: '1px solid rgba(168, 85, 247, 0.35)',
                        color: '#D8B4FE',
                        borderRadius: '3px',
                        padding: '2px 6px',
                        fontSize: '10px',
                        fontWeight: 700,
                      }}
                    >
                      {s}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Grupo 3: Equipo & Observaciones */}
          <div
            style={{
              background: 'var(--bg-carbon)',
              border: '1px solid var(--border-steel)',
              borderRadius: '6px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--bey-purple)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Equipo &amp; Observaciones
            </div>
            <div className="tabular" style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Rol en cancha</span>
                <strong style={{ color: 'var(--text-white)', textAlign: 'right' }}>{pit.preferredRole || '—'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Práctica drivers</span>
                <strong style={{ color: 'var(--accent-emerald)' }}>{pit.driverHours || '—'}</strong>
              </div>
            </div>
            <div style={{ marginTop: '2px' }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '4px' }}>
                Notas de Pits
              </div>
              <div
                style={{
                  fontSize: '12px',
                  lineHeight: 1.45,
                  color: pit.notes ? 'var(--text-silver)' : 'var(--text-muted)',
                  background: 'rgba(19, 22, 34, 0.7)',
                  border: '1px solid var(--border-steel)',
                  borderRadius: '4px',
                  padding: '8px',
                  minHeight: '58px',
                }}
              >
                {pit.notes || '—'}
              </div>
            </div>
          </div>
        </div>
        </CardContent>
      </Card>

      {/* Lightbox interactivo para fotos */}
      <PitLightboxEffects
        open={activePhoto !== null}
        count={photos.length}
        onClose={() => setLightboxIdx(null)}
        onPrev={() => setLightboxIdx((prev) => (prev === null ? null : (prev - 1 + photos.length) % photos.length))}
        onNext={() => setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % photos.length))}
      />
      {activePhoto && lightboxIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Foto del robot #${team.team}`}
          onClick={() => setLightboxIdx(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(9, 10, 15, 0.92)',
            backdropFilter: 'blur(6px)',
            zIndex: 200,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            gap: '12px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '820px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <div className="tabular" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-white)' }}>
              #{team.team} • {activePhoto.caption || `Foto ${lightboxIdx + 1}`}{' '}
              <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>
                ({lightboxIdx + 1}/{photos.length})
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Foto anterior"
                    onClick={() => setLightboxIdx((lightboxIdx - 1 + photos.length) % photos.length)}
                    className="btn-ghost"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Anterior
                  </button>
                  <button
                    type="button"
                    aria-label="Foto siguiente"
                    onClick={() => setLightboxIdx((lightboxIdx + 1) % photos.length)}
                    className="btn-ghost"
                  >
                    Siguiente <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              <a
                href={`/api/pit/photo?id=${encodeURIComponent(activePhoto.photoId)}${
                  activePhoto.eventCode ? `&event=${encodeURIComponent(activePhoto.eventCode)}` : ''
                }`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost"
                style={{ textDecoration: 'none', borderColor: 'var(--bey-cyan)', color: 'var(--bey-cyan)' }}
              >
                Abrir original <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button type="button" aria-label="Cerrar foto" onClick={() => setLightboxIdx(null)} className="btn-ghost">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <img
            src={`/api/pit/photo?id=${encodeURIComponent(activePhoto.photoId)}${
              activePhoto.eventCode ? `&event=${encodeURIComponent(activePhoto.eventCode)}` : ''
            }`}
            alt={`#${team.team} ${activePhoto.caption}`}
            onClick={(e) => e.stopPropagation()}
            className="outline outline-1 -outline-offset-1 outline-white/10"
            style={{
              maxWidth: '92vw',
              maxHeight: '78vh',
              objectFit: 'contain',
              borderRadius: '8px',
              background: '#090A0F',
            }}
          />
        </div>
      )}
    </>
  );
}

function PitLightboxEffects({
  open,
  count,
  onClose,
  onPrev,
  onNext,
}: {
  open: boolean;
  count: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (count > 1 && e.key === 'ArrowLeft') onPrev();
      else if (count > 1 && e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, count, onClose, onPrev, onNext]);
  return null;
}
