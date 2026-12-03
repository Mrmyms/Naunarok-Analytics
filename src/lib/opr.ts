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
  blue1: number;
  blue2: number;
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
  blue1: number;
  blue2: number;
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
  matches: PlayedMatchScoreInput[]
): Map<number, OprDprStat> {
  const validMatches = matches.filter(
    (m) =>
      m.red1 > 0 &&
      m.red2 > 0 &&
      m.blue1 > 0 &&
      m.blue2 > 0 &&
      Number.isFinite(m.redScore) &&
      Number.isFinite(m.blueScore)
  );

  if (validMatches.length === 0) {
    return new Map();
  }

  const teamSet = new Set<number>();
  for (const m of validMatches) {
    teamSet.add(m.red1);
    teamSet.add(m.red2);
    teamSet.add(m.blue1);
    teamSet.add(m.blue2);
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

  const addEquation = (t1: number, t2: number, ownScore: number, oppScore: number) => {
    const i1 = idxMap.get(t1)!;
    const i2 = idxMap.get(t2)!;
    ata[i1][i1] += 1;
    ata[i2][i2] += 1;
    if (i1 !== i2) {
      ata[i1][i2] += 1;
      ata[i2][i1] += 1;
    } else {
      ata[i1][i1] += 2;
    }
    atbOwn[i1] += ownScore;
    atbOwn[i2] += ownScore;
    atbOpp[i1] += oppScore;
    atbOpp[i2] += oppScore;
  };

  for (const m of validMatches) {
    addEquation(m.red1, m.red2, m.redScore, m.blueScore);
    addEquation(m.blue1, m.blue2, m.blueScore, m.redScore);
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
  equations: { t1: number; t2: number; y: number }[],
  idxMap: Map<number, number>,
  n: number,
  lambda: number
): number[] {
  if (equations.length === 0 || n === 0) {
    return new Array<number>(n).fill(0);
  }
  const meanAlliance = equations.reduce((s, eq) => s + eq.y, 0) / equations.length;
  const mu = meanAlliance / 2;

  const ata: number[][] = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => (r === c ? lambda : 0))
  );
  const atb = new Array<number>(n).fill(0);

  for (const eq of equations) {
    const i1 = idxMap.get(eq.t1);
    const i2 = idxMap.get(eq.t2);
    if (i1 === undefined || i2 === undefined) continue;
    const residual = eq.y - 2 * mu;
    ata[i1][i1] += 1;
    ata[i2][i2] += 1;
    if (i1 !== i2) {
      ata[i1][i2] += 1;
      ata[i2][i1] += 1;
    } else {
      ata[i1][i1] += 2;
    }
    atb[i1] += residual;
    atb[i2] += residual;
  }

  const delta = solveLinearSystem(ata, atb);
  return delta.map((d) => (Number.isFinite(d) ? Math.round((mu + d) * 100) / 100 : Math.round(mu * 100) / 100));
}

export function computeBoprFromMatches(
  matches: BoprMatchInput[],
  source: 'toa' | 'ftcscout' | 'timestone'
): { map: Map<number, BoprMetrics>; lambdaUsed: number } {
  const validMatches = matches.filter(
    (m) =>
      m.red1 > 0 &&
      m.red2 > 0 &&
      m.blue1 > 0 &&
      m.blue2 > 0 &&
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

  const ownEqs: { t1: number; t2: number; y: number }[] = [];
  const oppEqs: { t1: number; t2: number; y: number }[] = [];
  const autoEqs: { t1: number; t2: number; y: number }[] = [];
  const teleEqs: { t1: number; t2: number; y: number }[] = [];
  const autoTeamSet = new Set<number>();
  const teleTeamSet = new Set<number>();

  for (const m of validMatches) {
    bump(m.red1);
    bump(m.red2);
    bump(m.blue1);
    bump(m.blue2);

    ownEqs.push({ t1: m.red1, t2: m.red2, y: m.redNpScore });
    ownEqs.push({ t1: m.blue1, t2: m.blue2, y: m.blueNpScore });
    oppEqs.push({ t1: m.red1, t2: m.red2, y: m.blueNpScore });
    oppEqs.push({ t1: m.blue1, t2: m.blue2, y: m.redNpScore });

    if (
      m.redAuto !== null &&
      m.redAuto !== undefined &&
      m.blueAuto !== null &&
      m.blueAuto !== undefined &&
      Number.isFinite(m.redAuto) &&
      Number.isFinite(m.blueAuto)
    ) {
      autoEqs.push({ t1: m.red1, t2: m.red2, y: m.redAuto });
      autoEqs.push({ t1: m.blue1, t2: m.blue2, y: m.blueAuto });
      autoTeamSet.add(m.red1);
      autoTeamSet.add(m.red2);
      autoTeamSet.add(m.blue1);
      autoTeamSet.add(m.blue2);
    }

    if (
      m.redTele !== null &&
      m.redTele !== undefined &&
      m.blueTele !== null &&
      m.blueTele !== undefined &&
      Number.isFinite(m.redTele) &&
      Number.isFinite(m.blueTele)
    ) {
      teleEqs.push({ t1: m.red1, t2: m.red2, y: m.redTele });
      teleEqs.push({ t1: m.blue1, t2: m.blue2, y: m.blueTele });
      teleTeamSet.add(m.red1);
      teleTeamSet.add(m.red2);
      teleTeamSet.add(m.blue1);
      teleTeamSet.add(m.blue2);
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
