'use client';

import React, { useMemo, useState } from 'react';
import {
  getTeamAutoOpr,
  getTeamDisplayName,
  getTeamEpa,
  getTeamNpOpr,
  getTeamReliability,
  getTeamTeleOpr,
} from '@/lib/metrics';
import type { TeamClassification } from '@/lib/roles';
import type { TeamAnalytics } from '@/lib/types';
import { cn } from '@/lib/cn';

type AxisPreset = 'auto-tele' | 'opr-rel' | 'opr-consistency';

const AXIS_PRESETS: Array<{
  id: AxisPreset;
  label: string;
  xLabel: string;
  yLabel: string;
  quadrants: [string, string, string, string]; // [topRight, topLeft, bottomRight, bottomLeft]
}> = [
  {
    id: 'auto-tele',
    label: 'Auto vs Teleop',
    xLabel: 'Auto (OPR / Prom)',
    yLabel: 'Teleop (OPR / Prom)',
    quadrants: ['Élite Completo', 'Fuerte en Teleop', 'Especialista Auto', 'En Desarrollo'],
  },
  {
    id: 'opr-rel',
    label: 'npOPR vs Confiabilidad',
    xLabel: 'npOPR / EPA',
    yLabel: 'Confiabilidad %',
    quadrants: ['Confiable y Alto', 'Seguro / Bajo Score', 'Alto Score / Riesgo', 'Bajo Impacto'],
  },
  {
    id: 'opr-consistency',
    label: 'npOPR vs Piso (Consistencia)',
    xLabel: 'npOPR / EPA',
    yLabel: 'Piso (Mínimo)',
    quadrants: ['Élite Estable', 'Piso Seguro', 'Volátil / Explosivo', 'Bajo Impacto'],
  },
];

export function EquiposScatterPlot({
  teams,
  myTeam,
  classificationByTeam,
  onSelectTeam,
}: {
  teams: TeamAnalytics[];
  myTeam: number;
  classificationByTeam: Map<number, TeamClassification>;
  onSelectTeam: (teamNum: number) => void;
}) {
  const [preset, setPreset] = useState<AxisPreset>('auto-tele');
  const [hoveredTeam, setHoveredTeam] = useState<number | null>(null);

  const cfg = AXIS_PRESETS.find((p) => p.id === preset) || AXIS_PRESETS[0];

  const points = useMemo(() => {
    const raw = teams.map((t) => {
      const npOpr = getTeamNpOpr(t) ?? getTeamEpa(t);
      const au = getTeamAutoOpr(t) ?? t.autoAvg;
      const te = getTeamTeleOpr(t) ?? t.teleAvg;
      const rel = getTeamReliability(t) ?? 75;
      const floor = t.consistency?.floor ?? Math.max(0, npOpr * 0.65);

      let x = au;
      let y = te;
      if (preset === 'opr-rel') {
        x = npOpr;
        y = rel;
      } else if (preset === 'opr-consistency') {
        x = npOpr;
        y = floor;
      }

      return { team: t, x, y, npOpr, rel };
    });

    if (raw.length === 0) {
      return { items: [], minX: 0, maxX: 100, minY: 0, maxY: 100, medX: 50, medY: 50 };
    }

    const xs = raw.map((r) => r.x).sort((a, b) => a - b);
    const ys = raw.map((r) => r.y).sort((a, b) => a - b);

    const minX = Math.floor(Math.min(...xs) * 0.9);
    const maxX = Math.ceil(Math.max(...xs, minX + 10) * 1.08);
    const minY = preset === 'opr-rel' ? Math.max(0, Math.floor(Math.min(...ys) - 5)) : Math.floor(Math.min(...ys) * 0.9);
    const maxY = preset === 'opr-rel' ? 102 : Math.ceil(Math.max(...ys, minY + 10) * 1.08);

    const medX = xs[Math.floor(xs.length / 2)];
    const medY = ys[Math.floor(ys.length / 2)];

    return { items: raw, minX, maxX, minY, maxY, medX, medY };
  }, [teams, preset]);

  const W = 680;
  const H = 380;
  const PAD_L = 48;
  const PAD_R = 20;
  const PAD_T = 22;
  const PAD_B = 38;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const toX = (v: number) =>
    PAD_L + ((v - points.minX) / Math.max(1, points.maxX - points.minX)) * plotW;
  const toY = (v: number) =>
    PAD_T + plotH - ((v - points.minY) / Math.max(1, points.maxY - points.minY)) * plotH;

  const medPxX = toX(points.medX);
  const medPxY = toY(points.medY);

  const activePoint =
    points.items.find((p) => p.team.team === hoveredTeam) ||
    points.items.find((p) => p.team.team === myTeam) ||
    null;

  return (
    <div className="rounded-xl border border-[#23283D] bg-[#0E1018]/95 p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {AXIS_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer',
                preset === p.id
                  ? 'border-purple-500/55 bg-purple-500/20 text-purple-200'
                  : 'border-[#23283D] bg-[#131622] text-slate-400 hover:text-slate-200'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        {activePoint && (
          <button
            type="button"
            onClick={() => onSelectTeam(activePoint.team.team)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#343B59] bg-[#131622] px-2.5 py-1 text-xs tabular hover:border-purple-400 cursor-pointer"
          >
            <span className="font-mono font-black text-white">#{activePoint.team.team}</span>
            {getTeamDisplayName(activePoint.team) && (
              <span className="hidden sm:inline text-slate-400 truncate max-w-[140px]">
                {getTeamDisplayName(activePoint.team)}
              </span>
            )}
            <span className="font-mono text-[11px] text-slate-300">
              X {activePoint.x.toFixed(1)} · Y {activePoint.y.toFixed(1)}
            </span>
          </button>
        )}
      </div>

      {points.items.length === 0 ? (
        <div className="py-16 text-center text-xs text-slate-400">
          Sin equipos para graficar con los filtros actuales.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full min-w-[460px] max-h-[420px] select-none"
            role="img"
            aria-label={`Mapa 2D de equipos: ${cfg.label}`}
          >
            {/* Plot border */}
            <rect
              x={PAD_L}
              y={PAD_T}
              width={plotW}
              height={plotH}
              rx={8}
              fill="#090A0F"
              stroke="#23283D"
            />

            {/* Quadrant median lines */}
            <line
              x1={medPxX}
              y1={PAD_T}
              x2={medPxX}
              y2={PAD_T + plotH}
              stroke="#343B59"
              strokeDasharray="4 4"
            />
            <line
              x1={PAD_L}
              y1={medPxY}
              x2={PAD_L + plotW}
              y2={medPxY}
              stroke="#343B59"
              strokeDasharray="4 4"
            />

            {/* Quadrant Labels */}
            <text x={PAD_L + plotW - 8} y={PAD_T + 16} textAnchor="end" fill="#A855F7" fontSize="10" fontWeight="700" opacity="0.75">
              {cfg.quadrants[0]}
            </text>
            <text x={PAD_L + 8} y={PAD_T + 16} textAnchor="start" fill="#94A3B8" fontSize="10" fontWeight="700" opacity="0.65">
              {cfg.quadrants[1]}
            </text>
            <text x={PAD_L + plotW - 8} y={PAD_T + plotH - 8} textAnchor="end" fill="#94A3B8" fontSize="10" fontWeight="700" opacity="0.65">
              {cfg.quadrants[2]}
            </text>
            <text x={PAD_L + 8} y={PAD_T + plotH - 8} textAnchor="start" fill="#64748B" fontSize="10" fontWeight="700" opacity="0.65">
              {cfg.quadrants[3]}
            </text>

            {/* Axis Labels */}
            <text x={PAD_L + plotW / 2} y={H - 8} textAnchor="middle" fill="#94A3B8" fontSize="11" fontWeight="700">
              {cfg.xLabel}
            </text>
            <text
              x={14}
              y={PAD_T + plotH / 2}
              textAnchor="middle"
              fill="#94A3B8"
              fontSize="11"
              fontWeight="700"
              transform={`rotate(-90 14 ${PAD_T + plotH / 2})`}
            >
              {cfg.yLabel}
            </text>

            {/* Team Bubbles */}
            {points.items.map((pt) => {
              const cx = toX(pt.x);
              const cy = toY(pt.y);
              const isMine = pt.team.team === myTeam;
              const isHover = pt.team.team === hoveredTeam;
              const cls = classificationByTeam.get(pt.team.team);
              const fill = isMine ? '#A855F7' : cls?.tierColor || '#94A3B8';
              const r = isMine ? 7.5 : isHover ? 7 : 5.2;

              return (
                <g
                  key={pt.team.team}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredTeam(pt.team.team)}
                  onMouseLeave={() => setHoveredTeam((prev) => (prev === pt.team.team ? null : prev))}
                  onClick={() => onSelectTeam(pt.team.team)}
                >
                  {isMine && (
                    <circle cx={cx} cy={cy} r={12} fill="rgba(168,85,247,0.2)" stroke="#A855F7" strokeWidth="1.5" />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill={fill}
                    fillOpacity={isMine || isHover ? 0.95 : 0.78}
                    stroke="#090A0F"
                    strokeWidth="1.2"
                  />
                  {(isMine || isHover || cls?.tier === 'S') && (
                    <text
                      x={cx}
                      y={cy - r - 4}
                      textAnchor="middle"
                      fill={isMine ? '#E9D5FF' : '#F8FAFC'}
                      fontSize="10"
                      fontWeight="800"
                      fontFamily="monospace"
                    >
                      {pt.team.team}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
