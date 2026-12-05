'use client';

import React, { useId } from 'react';
import type { TeamAnalytics } from '@/lib/types';
import { getTeamAutoOpr, getTeamReliability, getTeamTeleOpr } from '@/lib/metrics';

interface TeamHexagonChartProps {
  team: TeamAnalytics;
  allTeams: TeamAnalytics[];
  className?: string;
}

export default function TeamHexagonChart({
  team,
  allTeams,
  className,
}: TeamHexagonChartProps) {
  const uid = useId().replace(/:/g, '');
  const fillGradId = `hex-fill-${uid}`;
  const strokeGradId = `hex-stroke-${uid}`;
  const bgGlowId = `hex-bg-${uid}`;
  const glowFilterId = `hex-glow-${uid}`;

  const teamAuto = getTeamAutoOpr(team) ?? team.autoAvg;
  const teamTele = getTeamTeleOpr(team) ?? team.teleAvg;
  const teamBal = team.balancinAutoAvg + team.balancinTeleAvg;
  const teamRel = getTeamReliability(team) ?? team.reliabilityPct;

  const maxAuto = Math.max(8, ...allTeams.map((t) => getTeamAutoOpr(t) ?? t.autoAvg));
  const maxTele = Math.max(12, ...allTeams.map((t) => getTeamTeleOpr(t) ?? t.teleAvg));
  const maxBal = Math.max(4, ...allTeams.map((t) => t.balancinAutoAvg + t.balancinTeleAvg));
  const maxFlor = Math.max(4, ...allTeams.map((t) => t.florAvg));
  const maxGarden = Math.max(4, ...allTeams.map((t) => t.gardenAvg));

  const clamp01 = (v: number) => Math.max(0.1, Math.min(1, Number.isFinite(v) ? v : 0));

  const axes = [
    {
      label: 'AUTO',
      val: clamp01(teamAuto / maxAuto),
      raw: teamAuto.toFixed(0),
      color: '#C084FC',
    },
    {
      label: 'TELEOP',
      val: clamp01(teamTele / maxTele),
      raw: teamTele.toFixed(0),
      color: '#38BDF8',
    },
    {
      label: 'BALANCÍN',
      val: clamp01(teamBal / maxBal),
      raw: teamBal.toFixed(1),
      color: '#60A5FA',
    },
    {
      label: 'FLOR',
      val: clamp01(team.florAvg / maxFlor),
      raw: team.florAvg.toFixed(1),
      color: '#FB7185',
    },
    {
      label: 'GARDEN',
      val: clamp01(team.gardenAvg / maxGarden),
      raw: team.gardenAvg.toFixed(1),
      color: '#34D399',
    },
    {
      label: 'FIABIL.',
      val: clamp01(teamRel / 100),
      raw: `${teamRel.toFixed(0)}%`,
      color: '#A78BFA',
    },
  ];

  const size = 240;
  const cx = 120;
  const cy = 120;
  const radius = 70;

  const pointAt = (idx: number, ratio: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 6;
    const r = ratio * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = axes
    .map((a, i) => {
      const p = pointAt(i, a.val);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={className ?? 'w-full max-w-[235px] mx-auto block select-none'}
      role="img"
      aria-label={`Hexágono de fortalezas de #${team.team}`}
    >
      <defs>
        <radialGradient id={bgGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.16" />
          <stop offset="65%" stopColor="#38BDF8" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#090A0F" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={fillGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C084FC" stopOpacity="0.48" />
          <stop offset="50%" stopColor="#818CF8" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.44" />
        </linearGradient>

        <linearGradient id={strokeGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E879F9" />
          <stop offset="50%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>

        <filter id={glowFilterId} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#A855F7" floodOpacity="0.55" />
        </filter>
      </defs>

      {/* Ambient radial glow */}
      <circle cx={cx} cy={cy} r={radius * 1.15} fill={`url(#${bgGlowId})`} />

      {/* Concentric hexagons */}
      {[0.25, 0.5, 0.75, 1].map((ring, idx) => {
        const pts = [0, 1, 2, 3, 4, 5]
          .map((i) => {
            const p = pointAt(i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <polygon
            key={ring}
            points={pts}
            fill={idx === 3 ? 'rgba(19, 22, 34, 0.45)' : 'none'}
            stroke={idx === 3 ? '#343B59' : '#23283D'}
            strokeWidth={idx === 3 ? '1.2' : '0.9'}
            strokeDasharray={idx < 3 ? '2.5 2.5' : undefined}
          />
        );
      })}

      {/* Axis spokes & labels */}
      {axes.map((ax, i) => {
        const outer = pointAt(i, 1);
        const lbl = pointAt(i, 1.32);
        return (
          <g key={ax.label}>
            <line
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="#272D45"
              strokeWidth="1"
            />
            <text
              x={lbl.x}
              y={lbl.y - 4}
              textAnchor="middle"
              dominantBaseline="central"
              fill={ax.color}
              fontSize="7.6"
              fontWeight="800"
              letterSpacing="0.04em"
            >
              <tspan x={lbl.x}>{ax.label}</tspan>
              <tspan x={lbl.x} dy="10.5" fill="#F8FAFC" fontSize="8.5" fontWeight="900">
                {ax.raw}
              </tspan>
            </text>
          </g>
        );
      })}

      {/* Data polygon with gradient fill & glow */}
      <polygon
        points={polygonPoints}
        fill={`url(#${fillGradId})`}
        stroke={`url(#${strokeGradId})`}
        strokeWidth="2.2"
        strokeLinejoin="round"
        filter={`url(#${glowFilterId})`}
      />

      {/* Vertex dots */}
      {axes.map((ax, i) => {
        const p = pointAt(i, ax.val);
        return (
          <g key={ax.label}>
            <circle cx={p.x} cy={p.y} r="4.5" fill={ax.color} fillOpacity="0.25" />
            <circle
              cx={p.x}
              cy={p.y}
              r="2.6"
              fill={ax.color}
              stroke="#F8FAFC"
              strokeWidth="1"
            />
          </g>
        );
      })}
    </svg>
  );
}
