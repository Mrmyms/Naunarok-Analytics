import type { BoprMetrics } from './types';

export interface OprDprStat {
  opr: number;
  dpr: number;
  ccwm: number;
  rankOff: number;
  rankDef: number;
  rankCombAvg: number;
}

export interface BoprMatchInput {
  red1: number;
  red2: number;
  red3?: number;
  blue1: number;
  blue2: number;
  blue3?: number;
  redNpScore: number;
  blueNpScore: number;
  redAuto?: number | null;
  blueAuto?: number | null;
  redTele?: number | null;
  blueTele?: number | null;
}

export interface PlayedMatchScoreInput {
  red1: number;
  red2: number;
  red3?: number;
  blue1: number;
  blue2: number;
  blue3?: number;
  redScore: number;
  blueScore: number;
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let c = col; c <= n; c++) {
      M[col][c] /= pivot;
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  return M.map((row) => row[n]);
}

export function computeOprDprFromMatches(
  matches: PlayedMatchScoreInput[],
  allow1v1 = false
): Map<number, OprDprStat> {
  const validMatches = matches.filter(
    (m) =>
      m.red1 > 0 &&
      m.blue1 > 0 &&
      (allow1v1 || (m.red2 > 0 && m.blue2 > 0)) &&
      Number.isFinite(m.redScore) &&
      Number.isFinite(m.blueScore)
  );

  if (validMatches.length === 0) {
    return new Map();
  }

  const teamSet = new Set<number>();
  for (const m of validMatches) {
    if (m.red1 > 0) teamSet.add(m.red1);
    if (m.red2 > 0) teamSet.add(m.red2);
    if (m.red3 && m.red3 > 0) teamSet.add(m.red3);
    if (m.blue1 > 0) teamSet.add(m.blue1);
    if (m.blue2 > 0) teamSet.add(m.blue2);
    if (m.blue3 && m.blue3 > 0) teamSet.add(m.blue3);
  }

  const teamIds = Array.from(teamSet).sort((a, b) => a - b);
  const idxMap = new Map<number, number>(teamIds.map((t, i) => [t, i]));
  const n = teamIds.length;

  // Normal equations: (M^T M + lambda * I) x = M^T y
  const lambda = 1e-4;
  const ata: number[][] = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => (r === c ? lambda : 0))
  );
  const atbOwn = new Array<number>(n).fill(0);
  const atbOpp = new Array<number>(n).fill(0);

  const addEquation = (allianceTeams: number[], ownScore: number, oppScore: number) => {
    const idxs = allianceTeams.map((t) => idxMap.get(t)!);
    for (let a = 0; a < idxs.length; a++) {
      const ia = idxs[a];
      atbOwn[ia] += ownScore;
      atbOpp[ia] += oppScore;
      for (let b = 0; b < idxs.length; b++) {
        ata[ia][idxs[b]] += 1;
      }
    }
  };

  for (const m of validMatches) {
    const reds = [m.red1, m.red2, m.red3 ?? 0].filter((t) => t > 0);
    const blues = [m.blue1, m.blue2, m.blue3 ?? 0].filter((t) => t > 0);
    addEquation(reds, m.redScore, m.blueScore);
    addEquation(blues, m.blueScore, m.redScore);
  }

  const oprVec = solveLinearSystem(ata, atbOwn);
  const dprVec = solveLinearSystem(ata, atbOpp);

  const entries = teamIds.map((team, idx) => {
    const opr = Math.round(oprVec[idx] * 100) / 100;
    const dpr = Math.round(dprVec[idx] * 100) / 100;
    const ccwm = Math.round((opr - dpr) * 100) / 100;
    return { team, opr, dpr, ccwm, rankOff: 0, rankDef: 0 };
  });

  // Rank Ofensivo: mayor OPR = #1
  [...entries]
    .sort((a, b) => b.opr - a.opr || b.ccwm - a.ccwm || a.team - b.team)
    .forEach((e, i) => {
      e.rankOff = i + 1;
    });

  // Rank Defensivo: menor DPR = #1
  [...entries]
    .sort((a, b) => a.dpr - b.dpr || b.ccwm - a.ccwm || a.team - b.team)
    .forEach((e, i) => {
      e.rankDef = i + 1;
    });

  const out = new Map<number, OprDprStat>();
  for (const e of entries) {
    out.set(e.team, {
      opr: e.opr,
      dpr: e.dpr,
      ccwm: e.ccwm,
      rankOff: e.rankOff,
      rankDef: e.rankDef,
      rankCombAvg: Math.round(((e.rankOff + e.rankDef) / 2) * 10) / 10,
    });
  }

  return out;
}

function solveCenteredRidge(
  equations: { teams: number[]; y: number }[],
  idxMap: Map<number, number>,
  n: number,
  lambda: number
): number[] {
  if (equations.length === 0 || n === 0) {
    return new Array<number>(n).fill(0);
  }
  const totalSlots = equations.reduce((s, eq) => s + Math.max(1, eq.teams.length), 0);
  const totalScore = equations.reduce((s, eq) => s + eq.y, 0);
  const mu = totalScore / Math.max(1, totalSlots);

  const ata: number[][] = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => (r === c ? lambda : 0))
  );
  const atb = new Array<number>(n).fill(0);

  for (const eq of equations) {
    const idxs = eq.teams.map((t) => idxMap.get(t)).filter((i): i is number => i !== undefined);
    if (idxs.length === 0) continue;
    const residual = eq.y - idxs.length * mu;
    for (let a = 0; a < idxs.length; a++) {
      const ia = idxs[a];
      atb[ia] += residual;
      for (let b = 0; b < idxs.length; b++) {
        ata[ia][idxs[b]] += 1;
      }
    }
  }

  const delta = solveLinearSystem(ata, atb);
  return delta.map((d) => (Number.isFinite(d) ? Math.round((mu + d) * 100) / 100 : Math.round(mu * 100) / 100));
}

export function computeBoprFromMatches(
  matches: BoprMatchInput[],
  source: 'toa' | 'ftcscout' | 'timestone' | 'local',
  allow1v1 = false
): { map: Map<number, BoprMetrics>; lambdaUsed: number } {
  const validMatches = matches.filter(
    (m) =>
      m.red1 > 0 &&
      m.blue1 > 0 &&
      (allow1v1 || (m.red2 > 0 && m.blue2 > 0)) &&
      Number.isFinite(m.redNpScore) &&
      Number.isFinite(m.blueNpScore)
  );

  if (validMatches.length === 0) {
    return { map: new Map(), lambdaUsed: 0 };
  }

  const teamSet = new Set<number>();
  const matchesPlayedCount = new Map<number, number>();
  const bump = (t: number) => {
    teamSet.add(t);
    matchesPlayedCount.set(t, (matchesPlayedCount.get(t) || 0) + 1);
  };

  const ownEqs: { teams: number[]; y: number }[] = [];
  const oppEqs: { teams: number[]; y: number }[] = [];
  const autoEqs: { teams: number[]; y: number }[] = [];
  const teleEqs: { teams: number[]; y: number }[] = [];
  const autoTeamSet = new Set<number>();
  const teleTeamSet = new Set<number>();

  for (const m of validMatches) {
    const redTeams = [m.red1, m.red2, m.red3 ?? 0].filter((t) => t > 0);
    const blueTeams = [m.blue1, m.blue2, m.blue3 ?? 0].filter((t) => t > 0);
    redTeams.forEach(bump);
    blueTeams.forEach(bump);

    ownEqs.push({ teams: redTeams, y: m.redNpScore });
    ownEqs.push({ teams: blueTeams, y: m.blueNpScore });
    oppEqs.push({ teams: redTeams, y: m.blueNpScore });
    oppEqs.push({ teams: blueTeams, y: m.redNpScore });

    if (
      m.redAuto !== null &&
      m.redAuto !== undefined &&
      m.blueAuto !== null &&
      m.blueAuto !== undefined &&
      Number.isFinite(m.redAuto) &&
      Number.isFinite(m.blueAuto)
    ) {
      autoEqs.push({ teams: redTeams, y: m.redAuto });
      autoEqs.push({ teams: blueTeams, y: m.blueAuto });
      redTeams.forEach((t) => autoTeamSet.add(t));
      blueTeams.forEach((t) => autoTeamSet.add(t));
    }

    if (
      m.redTele !== null &&
      m.redTele !== undefined &&
      m.blueTele !== null &&
      m.blueTele !== undefined &&
      Number.isFinite(m.redTele) &&
      Number.isFinite(m.blueTele)
    ) {
      teleEqs.push({ teams: redTeams, y: m.redTele });
      teleEqs.push({ teams: blueTeams, y: m.blueTele });
      redTeams.forEach((t) => teleTeamSet.add(t));
      blueTeams.forEach((t) => teleTeamSet.add(t));
    }
  }

  const teamIds = Array.from(teamSet).sort((a, b) => a - b);
  const idxMap = new Map<number, number>(teamIds.map((t, i) => [t, i]));
  const n = teamIds.length;

  const avgMatches = (validMatches.length * 4) / Math.max(1, n);
  const lambdaUsed = Math.round(Math.max(0.5, Math.min(2.5, 4.0 / Math.max(1, avgMatches))) * 100) / 100;

  const boprVec = solveCenteredRidge(ownEqs, idxMap, n, lambdaUsed);
  const bdprVec = solveCenteredRidge(oppEqs, idxMap, n, lambdaUsed);
  const autoVec = autoEqs.length > 0 ? solveCenteredRidge(autoEqs, idxMap, n, lambdaUsed) : null;
  const teleVec = teleEqs.length > 0 ? solveCenteredRidge(teleEqs, idxMap, n, lambdaUsed) : null;

  const entries = teamIds.map((team, idx) => {
    const bopr = boprVec[idx];
    const bdpr = bdprVec[idx];
    const bccwm = Math.round((bopr - bdpr) * 100) / 100;
    const autoBopr = autoVec && autoTeamSet.has(team) ? autoVec[idx] : null;
    const teleBopr = teleVec && teleTeamSet.has(team) ? teleVec[idx] : null;
    return {
      team,
      bopr,
      autoBopr,
      teleBopr,
      bdpr,
      bccwm,
      bRankOff: 0,
      bRankDef: 0,
      matchesUsed: matchesPlayedCount.get(team) || 0,
    };
  });

  [...entries]
    .sort((a, b) => b.bopr - a.bopr || b.bccwm - a.bccwm || a.team - b.team)
    .forEach((e, i) => {
      e.bRankOff = i + 1;
    });

  [...entries]
    .sort((a, b) => a.bdpr - b.bdpr || b.bccwm - a.bccwm || a.team - b.team)
    .forEach((e, i) => {
      e.bRankDef = i + 1;
    });

  const out = new Map<number, BoprMetrics>();
  for (const e of entries) {
    out.set(e.team, {
      bopr: e.bopr,
      autoBopr: e.autoBopr,
      teleBopr: e.teleBopr,
      bdpr: e.bdpr,
      bccwm: e.bccwm,
      bRankOff: e.bRankOff,
      bRankDef: e.bRankDef,
      bRankCombAvg: Math.round(((e.bRankOff + e.bRankDef) / 2) * 10) / 10,
      matchesUsed: e.matchesUsed,
      lambdaUsed,
      source,
    });
  }

  return { map: out, lambdaUsed };
}
