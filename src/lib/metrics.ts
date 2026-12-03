import type {
  AnalyticsPayload,
  ScheduleMatch,
  TeamAnalytics,
  TimestoneMatchSim,
} from '@/lib/types';

export function getTeamDisplayName(t: TeamAnalytics | undefined | null): string {
  if (!t) return '';
  return (
    t.displayName ||
    t.pit?.teamName ||
    t.ftcScout?.teamName ||
    t.toa?.teamName ||
    t.timestone?.name ||
    ''
  );
}

export function getTeamNpOpr(t: TeamAnalytics | undefined | null): number | null {
  if (!t) return null;
  return t.bopr?.bopr ?? t.ftcScout?.npOpr ?? t.toa?.toaNpOpr ?? t.timestone?.opr ?? null;
}

export function getTeamAutoOpr(t: TeamAnalytics | undefined | null): number | null {
  if (!t) return null;
  return t.bopr?.autoBopr ?? t.ftcScout?.autoOpr ?? t.timestone?.autoEst ?? null;
}

export function getTeamTeleOpr(t: TeamAnalytics | undefined | null): number | null {
  if (!t) return null;
  return t.bopr?.teleBopr ?? t.ftcScout?.teleOpr ?? t.timestone?.teleEst ?? null;
}

export function getTeamEpa(t: TeamAnalytics | undefined | null): number {
  if (!t) return 0;
  if (t.matchesPlayed > 0) return t.epaNetAvg;
  return t.timestone?.epa ?? getTeamNpOpr(t) ?? 0;
}

export function getTeamReliability(t: TeamAnalytics | undefined | null): number | null {
  if (!t) return null;
  if (t.matchesPlayed > 0) return t.reliabilityPct;
  if (t.timestone?.reliabilityPct !== undefined) return t.timestone.reliabilityPct;
  return null;
}

export function getTeamRecord(t: TeamAnalytics | undefined | null): string {
  if (!t) return '—';
  if (t.ftcScout && t.ftcScout.qualMatchesPlayed > 0) {
    return `${t.ftcScout.wins}-${t.ftcScout.losses}-${t.ftcScout.ties}`;
  }
  if (t.toa && t.toa.played > 0) {
    return `${t.toa.wins}-${t.toa.losses}-${t.toa.ties}`;
  }
  return '—';
}

export interface UnifiedMatchItem {
  key: string;
  matchNum: number;
  level: string;
  isQual: boolean;
  played: boolean;
  red: [number, number];
  blue: [number, number];
  redScore: number | null;
  blueScore: number | null;
  redNpScore: number | null;
  blueNpScore: number | null;
  redEst: number | null;
  blueEst: number | null;
  redWinPct: number | null;
  blueWinPct: number | null;
  redAutoConflict: boolean;
  blueAutoConflict: boolean;
  scheduledTime: string | null;
  scheduleMatch: ScheduleMatch | null;
  timestoneMatch: TimestoneMatchSim | null;
}

export function buildUnifiedMatches(payload: AnalyticsPayload | null): UnifiedMatchItem[] {
  if (!payload) return [];

  const tsByKey = new Map<string, TimestoneMatchSim>();
  const tsMatches = payload.timestone?.matches || [];
  for (const m of tsMatches) {
    const isQual = m.nivel.toUpperCase().includes('QUAL');
    const key = isQual ? `Q-${m.match}` : `P-${m.nivel.toUpperCase()}-${m.match}`;
    tsByKey.set(key, m);
  }

  const teamMap = new Map(payload.teams.map((t) => [t.team, t]));
  const estimateAlliance = (a: number, b: number) => {
    const ta = teamMap.get(a);
    const tb = teamMap.get(b);
    return Math.round((getTeamEpa(ta) + getTeamEpa(tb)) * 10) / 10;
  };

  const result: UnifiedMatchItem[] = [];
  const usedKeys = new Set<string>();

  const schedList = payload.scheduleMatches || [];
  for (const sm of schedList) {
    const isQual = sm.tournamentLevel.toUpperCase().includes('QUAL');
    const key = isQual
      ? `Q-${sm.matchNum}`
      : `P-${sm.tournamentLevel.toUpperCase()}-${sm.series ?? sm.matchNum}-${sm.matchNum}`;
    const ts = isQual ? tsByKey.get(`Q-${sm.matchNum}`) || null : null;
    if (ts) usedKeys.add(`Q-${sm.matchNum}`);

    const reds = sm.teams.filter((t) => t.alliance === 'Red' && !t.surrogate).map((t) => t.teamNumber);
    const blues = sm.teams.filter((t) => t.alliance === 'Blue' && !t.surrogate).map((t) => t.teamNumber);
    const allReds = sm.teams.filter((t) => t.alliance === 'Red').map((t) => t.teamNumber);
    const allBlues = sm.teams.filter((t) => t.alliance === 'Blue').map((t) => t.teamNumber);
    const rPair: [number, number] = [reds[0] ?? allReds[0] ?? 0, reds[1] ?? allReds[1] ?? 0];
    const bPair: [number, number] = [blues[0] ?? allBlues[0] ?? 0, blues[1] ?? allBlues[1] ?? 0];

    const rScore = sm.scores?.red?.totalPoints ?? ts?.redReal ?? null;
    const bScore = sm.scores?.blue?.totalPoints ?? ts?.blueReal ?? null;
    const rNp = sm.scores?.red?.totalPointsNp ?? null;
    const bNp = sm.scores?.blue?.totalPointsNp ?? null;

    const rEst = ts?.redEst ?? (rPair[0] || rPair[1] ? estimateAlliance(rPair[0], rPair[1]) : null);
    const bEst = ts?.blueEst ?? (bPair[0] || bPair[1] ? estimateAlliance(bPair[0], bPair[1]) : null);

    let rWin = ts?.redWinPct ?? null;
    let bWin = ts?.blueWinPct ?? null;
    if (rWin === null && rEst !== null && bEst !== null) {
      const diff = rEst - bEst;
      const prob = 1 / (1 + Math.exp(-diff / 18));
      rWin = Math.round(prob * 100);
      bWin = 100 - rWin;
    }

    result.push({
      key,
      matchNum: sm.matchNum,
      level: sm.tournamentLevel,
      isQual,
      played: Boolean(sm.hasBeenPlayed || ts?.jugado || (rScore !== null && bScore !== null)),
      red: rPair,
      blue: bPair,
      redScore: rScore,
      blueScore: bScore,
      redNpScore: rNp,
      blueNpScore: bNp,
      redEst: rEst,
      blueEst: bEst,
      redWinPct: rWin,
      blueWinPct: bWin,
      redAutoConflict: Boolean(ts?.redAutoConflict),
      blueAutoConflict: Boolean(ts?.blueAutoConflict),
      scheduledTime: sm.actualStartTime || sm.scheduledStartTime || null,
      scheduleMatch: sm,
      timestoneMatch: ts,
    });
  }

  // Fallback / append any Timestone matches not in scheduleMatches
  for (const m of tsMatches) {
    const isQual = m.nivel.toUpperCase().includes('QUAL');
    const qKey = isQual ? `Q-${m.match}` : `P-${m.nivel.toUpperCase()}-${m.match}`;
    if (usedKeys.has(qKey)) continue;
    result.push({
      key: qKey,
      matchNum: m.match,
      level: m.nivel,
      isQual,
      played: m.jugado,
      red: [m.red1, m.red2],
      blue: [m.blue1, m.blue2],
      redScore: m.redReal,
      blueScore: m.blueReal,
      redNpScore: m.redReal,
      blueNpScore: m.blueReal,
      redEst: m.redEst,
      blueEst: m.blueEst,
      redWinPct: m.redWinPct,
      blueWinPct: m.blueWinPct,
      redAutoConflict: m.redAutoConflict,
      blueAutoConflict: m.blueAutoConflict,
      scheduledTime: null,
      scheduleMatch: null,
      timestoneMatch: m,
    });
  }

  return result.sort((a, b) => {
    if (a.isQual && !b.isQual) return -1;
    if (!a.isQual && b.isQual) return 1;
    return a.matchNum - b.matchNum;
  });
}
