export interface MatchRecord {
  id: number;
  timestamp: string;
  match: number;
  team: number;
  alliance: 'AZUL' | 'ROJO';
  scouter: string;
  startPos: string;
  autoLeave: boolean;
  autoPark: boolean;
  autoHivePollen: number;
  autoHiveNectar: number;
  autoFlowerPollen: number;
  autoFlowerNectar: number;
  teleopHivePollen: number;
  teleopHiveNectar: number;
  flowerOwnership: string;
  flowerOwnedCount: number;
  teleopFlowerPollen: number;
  teleopFlowerNectar: number;
  bottomNectar: boolean;
  gardenElements: number;
  gardenDescore: boolean;
  teleopPark: boolean;
  status: string;
  minorFouls: number;
  majorFouls: number;
  cards: string;
  driverSkill: number;
  notes: string;
  autoScore: number;
  teleScore: number;
  foulsScore: number;
  netScore: number;
  frcMetrics?: {
    preload?: 'NONE' | 'BLOCK' | 'DISC';
    autoMove: boolean;
    autoBlocks?: number;
    autoDiscsLvl1?: number;
    autoDiscsLvl2?: number;
    teleBlocks?: number;
    teleBlocksDouble?: number;
    forgeLvl1?: number;
    forgeLvl2?: number;
    forgeLvl3?: number;
    teleDiscsLvl1?: number;
    teleDiscsLvl2?: number;
    throneLevel?: 'NONE' | 'LVL1' | 'LVL2';
    throneCoopClimb?: boolean;
    doublePointsTriggered?: boolean;
    crossMidfield: boolean;
    autoNvl1: boolean;
    gloton: boolean;
    shooter: boolean;
    endgameLevel: 'NVL3' | 'NVL2' | 'NVL1' | 'NONE';
    humanFuel: number;
    allianceAutoScore: number;
    allianceTeleScore: number;
  };
}

export interface TimestoneTeamMetric {
  rankEpa: number;
  team: number;
  name: string;
  matches: number;
  epa: number;
  epaOperational: number;
  scoreEst: number;
  autoEst: number;
  teleEst: number;
  endEst: number;
  foulsEst: number;
  tipsEst: number;
  canTopNectar: boolean;
  floresTop: number;
  piezasFlor: number;
  reliabilityPct: number;
  excludedOldFailures: number;
  posEstimada: string;
  opr?: number | null;
  dpr?: number | null;
  ccwm?: number | null;
  rankOff?: number | null;
  rankDef?: number | null;
  rankCombAvg?: number | null;
}

export interface TimestoneMatchSim {
  evento: string;
  nivel: string;
  match: number;
  jugado: boolean;
  red1: number;
  red2: number;
  red3?: number;
  blue1: number;
  blue2: number;
  blue3?: number;
  redEst: number;
  blueEst: number;
  redWinPct: number;
  blueWinPct: number;
  tiePct: number;
  ganadorEst: string;
  redFloresTap: number;
  blueFloresTap: number;
  redAutoConflict: boolean;
  blueAutoConflict: boolean;
  redRpsEst: number;
  blueRpsEst: number;
  redReal: number | null;
  blueReal: number | null;
}

export interface TimestoneStandingRow {
  rankProyectado: number;
  team: number;
  name: string;
  pjJugados: number;
  pjRestantes: number;
  pjSim: number;
  rpsReales: number;
  rpsTotales: number;
  rpPromedio: number;
  scoreAcumulado: number;
  scorePromedio: number;
  rankMin: number;
  rankMax: number;
  probTop4Pct: number;
}

export interface TimestonePayload {
  available: boolean;
  eventCode: string;
  availableEvents: string[];
  updatedAt: string | null;
  isStale: boolean;
  ageMinutes: number | null;
  teams: TimestoneTeamMetric[];
  matches: TimestoneMatchSim[];
  standings: TimestoneStandingRow[];
}

export interface PitPhotoMeta {
  photoId: string;
  eventCode?: string;
  fileName: string;
  mimeType: string;
  caption: string;
  sizeBytes: number;
  timestamp: string;
}

export interface PitProfile {
  timestamp: string;
  team: number;
  teamName: string;
  scouter: string;
  chassisType: string;
  weightLb: number | null;
  intakeType: string;
  capacity: string;
  hiveMech: string;
  flowerMech: string;
  autoRoutines: string[];
  autoSide: string;
  sensorsVision: string[];
  claimedAutoPoints: number;
  driverHours: string;
  preferredRole: string;
  notes: string;
  photos: PitPhotoMeta[];
}

export interface FrcTeamStats {
  autoMovePct: number;
  autoBlocksAvg?: number;
  teleBlocksAvg?: number;
  autoDiscsAvg?: number;
  teleDiscsAvg?: number;
  doublePointsPct?: number;
  crossMidfieldPct: number;
  autoNvl1Pct: number;
  glotonPct: number;
  shooterPct: number;
  endgameNvl3Pct: number;
  endgameNvl2Pct: number;
  endgameNvl1Pct: number;
  endgameNonePct: number;
  endgameAvgPts: number;
  humanFuelAvg: number;
}

export interface TeamAnalytics {
  rank: number;
  team: number;
  matchesPlayed: number;
  epaNetAvg: number;
  autoAvg: number;
  teleAvg: number;
  balancinAutoAvg: number;
  balancinTeleAvg: number;
  florAvg: number;
  gardenAvg: number;
  flowerControlPct: number;
  flowersOwnedAvg: number;
  reliabilityPct: number;
  foulsAvg: number;
  driverAvg: number;
  // Detailed distributions & history from Captura_BIOBUZZ
  maxNet: number;
  minNet: number;
  maxAuto: number;
  minAuto: number;
  maxTele: number;
  minTele: number;
  autoHivePollenAvg: number;
  autoHiveNectarAvg: number;
  autoFlowerPollenAvg: number;
  autoFlowerNectarAvg: number;
  teleHivePollenAvg: number;
  teleHiveNectarAvg: number;
  teleFlowerPollenAvg: number;
  teleFlowerNectarAvg: number;
  autoLeavePct: number;
  autoParkPct: number;
  endgameParkPct: number;
  bottomNectarPct: number;
  gardenDescorePct: number;
  swarmPtsAvg: number;
  topStartPos: string;
  positions: Record<string, { count: number; pct: number }>;
  sidePositions?: Record<string, { count: number; pct: number }>;
  notes: { match: number; scouter: string; alliance: string; note: string; status: string }[];
  history: MatchRecord[];
  timestone?: TimestoneTeamMetric;
  pit?: PitProfile;
  bopr?: BoprMetrics;
  toa?: ToaTeamOfficial;
  crossCheck?: CrossCheckMetrics;
  ftcScout?: FtcScoutTeamStats;
  consistency?: ConsistencyMetrics;
  scheduleLuck?: ScheduleLuckMetrics;
  percentiles?: EventPercentiles;
  displayName?: string;
  frc?: FrcTeamStats;
}

export interface BoprMetrics {
  bopr: number;
  autoBopr: number | null;
  teleBopr: number | null;
  bdpr: number;
  bccwm: number;
  bRankOff: number;
  bRankDef: number;
  bRankCombAvg: number;
  matchesUsed: number;
  lambdaUsed: number;
  source: 'toa' | 'ftcscout' | 'timestone' | 'local';
}

export interface FtcScoutTeamStats {
  teamName: string;
  rank: number | null;
  rp: number | null;
  tb1: number | null;
  wins: number;
  losses: number;
  ties: number;
  dqs: number;
  qualMatchesPlayed: number;
  npOpr: number | null;
  totalOpr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  avgNp: number | null;
  minNp: number | null;
  maxNp: number | null;
  devNp: number | null;
  quickStats?: {
    totVal: number | null;
    totRank: number | null;
    autoVal: number | null;
    autoRank: number | null;
    dcVal: number | null;
    dcRank: number | null;
    egVal: number | null;
    egRank: number | null;
    count: number | null;
  };
}

export interface ConsistencyMetrics {
  stdDev: number;
  floor: number;
  ceiling: number;
  cv: number;
  label: 'Muy Estable' | 'Consistente' | 'Volátil';
}

export interface ScheduleLuckMetrics {
  sos: number;
  oppAvg: number;
  allyAvg: number;
  luckDelta: number;
  label: 'Fácil' | 'Neutral' | 'Duro';
}

export interface EventPercentiles {
  epa: number;
  npOpr: number;
  auto: number;
  tele: number;
  reliability: number;
}

export interface PicklistEntry {
  eventCode: string;
  teamNumber: number;
  tag: 'none' | 'top' | 'pick' | 'avoid' | 'drafted';
  rankOrder: number;
  notes: string;
  updatedBy: string;
  updatedAt: string;
}

export interface ToaTeamOfficial {
  rank: number;
  rankChange: number;
  toaOpr: number;
  toaNpOpr: number;
  wins: number;
  losses: number;
  ties: number;
  played: number;
  rp: number;
  tbp: number;
  highScore: number;
  dq: number;
  teamName: string;
}

export type BiasTag = 'verificado' | 'subvaluado' | 'inflado' | 'sin_cruce';

export interface CrossCheckMetrics {
  deltaBoprVsToa: number | null;
  deltaScoutVsBopr: number | null;
  deltaScoutVsToa: number | null;
  biasTag: BiasTag;
  auditMatchesCount: number;
  avgAllianceDiff: number | null;
}

export interface ToaMatchAudit {
  matchNum: number;
  alliance: 'ROJO' | 'AZUL';
  teams: number[];
  officialScore: number;
  officialNpScore: number;
  officialAuto: number | null;
  officialTele: number | null;
  officialPenalty: number;
  scoutedCount: number;
  scoutSumNet: number;
  scoutSumAuto: number;
  scoutSumTele: number;
  diffNet: number | null;
  flagged: boolean;
}

export interface ToaPayloadSummary {
  available: boolean;
  eventKey: string | null;
  playedQuals: number;
  totalQuals: number;
  teamsCount: number;
  lambdaUsed: number | null;
  flaggedAuditsCount: number;
  audits: ToaMatchAudit[];
  updatedAt: string | null;
}

export interface AnalyticsPayload {
  success: boolean;
  program?: 'FTC' | 'FRC';
  eventCode?: string;
  season?: number;
  partial?: boolean;
  timingMs?: {
    total: number;
    db: number;
    toa: number;
    ftcScout: number;
  };
  scoutingSheet?: string;
  updatedAt: string;
  matchesCount: number;
  teamsCount: number;
  pitCount?: number;
  teams: TeamAnalytics[];
  matches: MatchRecord[];
  timestone?: TimestonePayload;
  toa?: ToaPayloadSummary;
  ftcScout?: {
    available: boolean;
    eventName: string | null;
    regionCode: string | null;
    season: number;
    teamsCount: number;
    matchesCount: number;
  };
  scheduleMatches?: ScheduleMatch[];
  picklist?: PicklistEntry[];
  error?: string;
}

export interface ScheduleTeam {
  teamNumber: number;
  alliance: 'Red' | 'Blue';
  station: 'One' | 'Two' | 'Three' | string;
  surrogate?: boolean;
}

export interface ScheduleAllianceScores {
  totalPoints?: number | null;
  totalPointsNp?: number | null;
  autoPoints?: number | null;
  dcPoints?: number | null;
  autoLeavePoints?: number | null;
  autoParkPoints?: number | null;
  autoHivePoints?: number | null;
  dcHivePoints?: number | null;
  dcFlowerPoints?: number | null;
  dcGardenPoints?: number | null;
  dcParkPoints?: number | null;
  tips?: number | null;
  swarmRp?: boolean | null;
  pollinator1Rp?: boolean | null;
  pollinator2Rp?: boolean | null;
  penaltyPointsCommitted?: number | null;
  penaltyPointsByOpp?: number | null;
}

export interface ScheduleMatch {
  id: number;
  matchNum: number;
  series?: number;
  tournamentLevel: string;
  hasBeenPlayed?: boolean;
  scheduledStartTime?: string | null;
  actualStartTime?: string | null;
  description?: string | null;
  teams: ScheduleTeam[];
  scores?: {
    red?: ScheduleAllianceScores | null;
    blue?: ScheduleAllianceScores | null;
  } | null;
}

export interface EventRosterTeam {
  teamNumber: number;
  name: string;
}

