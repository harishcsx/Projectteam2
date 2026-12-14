/** Client-side view types mirroring API responses. */
export type Range = { low: number; point: number; high: number };
export type RoleSummary = { roleId: string; title: string; domain: string; fit: Range; required: Range; preferred: Range; interest: Range; evidenceStrength: number };
export type GapView = { skillId: string; name: string; kind: string; state: string; coverage: number; importance: number; reqLevel: number; userLevel: number; rolesSharingGap: number; hours: number; priority: number; reason: string; bridgeFrom?: string };
export type MatchOverview = {
  hasProfile: boolean;
  completeness: number;
  flags: string[];
  sparse: boolean;
  hero: RoleSummary & { unknownCount: number };
  alternates: RoleSummary[];
  all: RoleSummary[];
  strengths: { skillId: string; name: string; confidence: number; mastery: number; level: number }[];
  nextSkills: GapView[];
  hasPath: boolean;
};
export type MilestoneView = { id: string; code: string; title: string; description: string; howTo: string; icon: string; xp: number; category: string; earned: boolean; achievedAt: string | null; seen: boolean };
export type ProgressView = {
  today: string;
  streak: { current: number; best: number; freezes: number; lastActiveDate: string | null; activeToday: boolean; needsComeback: boolean };
  xp: { level: number; xp: number; floor: number; next: number; toNext: number; ratio: number };
  weekly: { goal: number; minutes: number };
  heatmap: { date: string; xp: number; minutes: number; actions: number; freezeUsed: boolean; future: boolean }[][];
  totals: { activeDays: number; minutes: number; freezesUsed: number };
  milestones: MilestoneView[];
  next: { code: string; title: string; icon: string; current: number; target: number; ratio: number; remaining: number; label: string } | null;
};
