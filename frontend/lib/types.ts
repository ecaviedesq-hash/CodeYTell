export type TeamBrief = {
  id: number;
  name: string;
  shortName: string;
  tla: string;
  crest: string | null;
  country?: string | null;
};

export type CompetitionBrief = {
  id?: number | null;
  name: string;
  code: string;
  emblem?: string | null;
  area?: string | null;
  type?: string | null;
  matches?: number;
};

export type Score = {
  home: number | null;
  away: number | null;
  htHome: number | null;
  htAway: number | null;
  winner: string | null;
};

export type Match = {
  id: number;
  utcDate: string;
  localDate: string | null;
  status: string;
  statusLabel: string;
  live: boolean;
  matchday: number | null;
  stage: string | null;
  stageLabel: string | null;
  venue: string | null;
  referee: string | null;
  competition: CompetitionBrief | null;
  home: TeamBrief;
  away: TeamBrief;
  score: Score;
  minute: number | null;
  lastUpdated?: string | null;
};

export type DashboardData = {
  date: string;
  timezone: string;
  source: string;
  demo: boolean;
  live: Match[];
  upcoming: Match[];
  results: Match[];
  recent: Match[];
  nextDay: Match[];
  other: Match[];
  competitions: CompetitionBrief[];
};

export type StatRow = {
  key: string;
  label: string;
  home: number | null;
  away: number | null;
};

export type SeasonComparison = {
  available: boolean;
  competition?: string;
  note: string;
  rows?: StatRow[];
  homeForm?: string[];
  awayForm?: string[];
  homePosition?: number | null;
  awayPosition?: number | null;
};

export type MatchDetail = Match & {
  source: string;
  lineupsAvailable: boolean;
  lineupNote: string;
  matchStats: StatRow[];
  seasonComparison: SeasonComparison;
};

export type FormSummary = {
  n: number;
  gf: number | null;
  ga: number | null;
  points: number;
  form: string[];
};

export type H2H = {
  available: boolean;
  played: number;
  homeWins?: number;
  draws?: number;
  awayWins?: number;
  homeGoals?: number;
  awayGoals?: number;
  matches: Match[];
  note?: string | null;
};

export type Prediction = {
  available: boolean;
  reason?: string | null;
  model: string;
  methodology: string[];
  explanation?: string;
  confidence?: string;
  window?: number;
  weights?: { season: number; recent: number };
  lambdas?: { home: number; away: number };
  probabilities?: { home: number; draw: number; away: number };
  overUnder?: { line: number; over: number; under: number };
  btts?: { yes: number; no: number };
  scorelines?: { home: number; away: number; probability: number }[];
  expectedGoals?: { home: number; away: number; label: string };
  analysis: string[];
  sample?: { homeMatches: number; awayMatches: number; seasonMatches: number; seasonModel: boolean; window?: number };
  features: {
    home: { last5: FormSummary; last10: FormSummary; window?: FormSummary; atHome: FormSummary; restDays: number | null };
    away: { last5: FormSummary; last10: FormSummary; window?: FormSummary; away: FormSummary; restDays: number | null };
    h2h: H2H | null;
    injuriesIncluded: boolean;
  };
  h2h: H2H | null;
  match?: {
    id: number;
    utcDate: string;
    home: TeamBrief;
    away: TeamBrief;
    competition: CompetitionBrief | null;
  };
};

export type ExplorerPlayer = Player & {
  available: boolean;
  medicalStatus: string;
};

export type ExplorerSide = {
  team: TeamBrief & { country?: string | null };
  standing: {
    position: number | null;
    points: number | null;
    goalDifference: number | null;
  } | null;
  form: FormSummary;
  recentMatches: Match[];
  squad: ExplorerPlayer[];
  calendar: {
    kind: string;
    matchesLast14Days: number;
    matchesLast30Days: number;
    daysSinceLastMatch: number | null;
    daysUntilNext: number | null;
    note: string;
  };
  medical: {
    injured: string;
    injuryType: string;
    recovery: string;
    suspended: string;
    doubtful: string;
    minutes: string;
    note: string;
  };
};

export type MatchExplorerData = {
  match: Match;
  window: number;
  windows: number[];
  source: string;
  home: ExplorerSide;
  away: ExplorerSide;
  baseline: {
    available?: boolean;
    probabilities?: { home: number; draw: number; away: number };
    lambdas?: { home: number; away: number };
    confidence?: string;
  };
  scenario: {
    available?: boolean;
    reason?: string | null;
    probabilities?: { home: number; draw: number; away: number };
    lambdas?: { home: number; away: number };
    overUnder?: { line: number; over: number; under: number };
    scorelines?: { home: number; away: number; probability: number }[];
    confidence?: string;
    analysis: string[];
    lineup?: {
      home: { attack: number; defense: number; removed: { id: number; name: string }[]; note: string | null };
      away: { attack: number; defense: number; removed: { id: number; name: string }[]; note: string | null };
    };
  };
  delta: {
    home: number;
    draw: number;
    away: number;
    lambdaHome: number;
    lambdaAway: number;
  } | null;
  unavailable: { home: number[]; away: number[] };
  notes: string[];
};

export type SeasonStats = {
  available: boolean;
  competition?: string | null;
  goals: number | null;
  assists: number | null;
  playedMatches: number | null;
  penalties: number | null;
  minutes: number | null;
  note?: string | null;
};

export type Player = {
  id: number;
  name: string;
  nationality: string | null;
  position: string | null;
  positionLabel: string;
  dateOfBirth: string | null;
  age: number | null;
  shirtNumber: number | null;
  team?: TeamBrief | null;
  photo?: string | null;
  photoNote?: string | null;
  seasonStats?: SeasonStats;
  availability?: { medical: string; note: string };
  trend?: { available: boolean; note: string };
  source?: string;
};

export type StandingRow = {
  position: number | null;
  played: number | null;
  won: number | null;
  draw: number | null;
  lost: number | null;
  points: number | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
  goalDifference: number | null;
  form: string[];
  team: TeamBrief | null;
  group?: string | null;
};

export type TeamProfile = {
  id: number;
  name: string;
  shortName: string;
  tla: string;
  crest: string | null;
  country: string | null;
  countryFlag: string | null;
  founded: number | null;
  venue: string | null;
  clubColors: string | null;
  website: string | null;
  coach: string | null;
  competitions: CompetitionBrief[];
  standing: (StandingRow & {
    competition: CompetitionBrief | null;
    homeRecord: StandingRow | null;
    awayRecord: StandingRow | null;
  }) | null;
  squad: Player[];
  results: Match[];
  upcoming: Match[];
  source: string;
};

export type CompetitionDetail = {
  competition: CompetitionBrief;
  season: { startDate?: string; endDate?: string; currentMatchday?: number | null } | null;
  tables: Record<string, StandingRow[]>;
  scorers: {
    player: { id: number; name: string; nationality: string | null; position: string | null };
    team: TeamBrief | null;
    goals: number | null;
    assists: number | null;
    penalties: number | null;
    playedMatches: number | null;
  }[];
  source: string;
};

export type Availability = {
  team: TeamBrief;
  source: string;
  medicalReportsAvailable: boolean;
  updatedAt: string;
  medical: {
    injured: string;
    injuryType: string;
    recovery: string;
    suspended: string;
    doubtful: string;
    minutes: string;
    note: string;
  };
  calendar: {
    kind: string;
    matchesLast14Days: number;
    matchesLast30Days: number;
    daysSinceLastMatch: number | null;
    daysUntilNext: number | null;
    note: string;
  };
  squad: { id: number; name: string; positionLabel: string; medicalStatus: string }[];
};

export type Favorite = {
  entityType: "team" | "player";
  entityId: string;
  name: string;
  crest: string | null;
  meta: { teamId?: number };
  createdAt?: string;
};

export type HistoryItem = {
  entityType: string;
  entityId: string;
  title: string;
  href: string;
  viewedAt?: string;
};

export type SearchResponse = {
  query: string;
  teams: TeamBrief[];
  players: (Player & { team?: TeamBrief | null })[];
  competitions: CompetitionBrief[];
};
