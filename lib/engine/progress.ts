/**
 * Streaks, XP, levels, weekly goal, heatmap and milestone rules. Pure functions.
 * Day boundaries use Asia/Kolkata time.
 */
import { PROGRESS } from "@/lib/config/weights";
import { MILESTONES } from "@/lib/config/milestones";

export function istDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: PROGRESS.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
const toUTC = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export const daysBetween = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 86400000);
export function addDays(s: string, n: number): string {
  return new Date(toUTC(s) + n * 86400000).toISOString().slice(0, 10);
}

export interface StreakState {
  current: number;
  best: number;
  lastActiveDate: string | null;
  freezes: number;
}
export interface StreakResult {
  streak: StreakState;
  changed: boolean;
  freezeDates: string[];
  reset: boolean;
  comeback: boolean;
  freezeEarned: boolean;
}

/** Apply one qualifying activity on `today`. */
export function applyActivity(s: StreakState, today: string): StreakResult {
  const base = { freezeDates: [] as string[], reset: false, comeback: false, freezeEarned: false };
  if (s.lastActiveDate === today) return { streak: s, changed: false, ...base };
  let { current, freezes } = s;
  const freezeDates: string[] = [];
  let reset = false;
  if (!s.lastActiveDate) current = 1;
  else {
    const missed = daysBetween(s.lastActiveDate, today) - 1;
    if (missed <= 0) current += 1;
    else if (freezes >= missed) {
      for (let i = 1; i <= missed; i++) freezeDates.push(addDays(s.lastActiveDate, i));
      freezes -= missed;
      current += 1;
    } else {
      reset = s.current > 0;
      current = 1;
    }
  }
  let freezeEarned = false;
  if (current > 0 && current % PROGRESS.freezeEvery === 0 && freezes < PROGRESS.maxFreezes) {
    freezes += 1;
    freezeEarned = true;
  }
  return {
    streak: { current, best: Math.max(s.best, current), lastActiveDate: today, freezes },
    changed: true,
    freezeDates,
    reset,
    comeback: reset,
    freezeEarned,
  };
}

/** Streak as displayed today: if more days were missed than freezes cover, it shows 0 (no guilt copy). */
export function displayStreak(s: StreakState, today: string): number {
  if (!s.lastActiveDate) return 0;
  const missed = daysBetween(s.lastActiveDate, today) - 1;
  return missed <= s.freezes ? s.current : 0;
}

export const xpForStep = (hours: number) => Math.max(PROGRESS.xp.stepMin, Math.round(hours * PROGRESS.xp.perHour));
export const levelFor = (xp: number) => Math.floor(Math.sqrt(xp / PROGRESS.levelDivisor)) + 1;
export const xpForLevel = (level: number) => PROGRESS.levelDivisor * (level - 1) ** 2;
export function levelProgress(xp: number) {
  const level = levelFor(xp);
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, xp, floor, next, toNext: next - xp, ratio: (xp - floor) / (next - floor) };
}

/** Monday of the IST week containing `day`. */
export function weekStart(day: string): string {
  const dow = new Date(toUTC(day)).getUTCDay(); // 0 Sun
  return addDays(day, -((dow + 6) % 7));
}
export function weeklyMinutes(acts: { date: string; minutes: number }[], today: string): number {
  const ws = weekStart(today);
  return acts.filter((a) => a.date >= ws && a.date <= today).reduce((s, a) => s + a.minutes, 0);
}

export interface HeatCell {
  date: string;
  xp: number;
  minutes: number;
  actions: number;
  freezeUsed: boolean;
  future: boolean;
}
/** 12 columns (weeks) x 7 rows (Mon..Sun), ending with the current week. */
export function heatmap(acts: { date: string; xp: number; minutes: number; actions: number; freezeUsed?: boolean }[], today: string, weeks = 12): HeatCell[][] {
  const byDate = new Map(acts.map((a) => [a.date, a]));
  const start = addDays(weekStart(today), -7 * (weeks - 1));
  const cols: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      const a = byDate.get(date);
      col.push({ date, xp: a?.xp ?? 0, minutes: a?.minutes ?? 0, actions: a?.actions ?? 0, freezeUsed: !!a?.freezeUsed, future: date > today });
    }
    cols.push(col);
  }
  return cols;
}

export interface MilestoneContext {
  stepsCompleted: number;
  streakCurrent: number;
  comeback: boolean;
  masteredCount: number;
  branchesComplete: number;
  topRolePoint: number; // 0..1
  evidenceCount: number;
  quickSteps: number;
  ifThenPlans: number;
  weeklyGoalMet: boolean;
}

export function milestoneProgress(code: string, c: MilestoneContext): number {
  switch (code) {
    case "FIRST_STEP": return c.stepsCompleted;
    case "ON_A_ROLL":
    case "WEEK_WARRIOR":
    case "UNSTOPPABLE": return c.streakCurrent;
    case "COMEBACK": return c.comeback ? 1 : 0;
    case "FIRST_SKILL_MASTERED": return c.masteredCount;
    case "BRANCH_COMPLETE": return c.branchesComplete;
    case "HALFWAY_THERE":
    case "ALMOST_READY":
    case "ROLE_READY": return Math.round(c.topRolePoint * 100);
    case "PROOF_BUILDER": return c.evidenceCount;
    case "QUICK_LEARNER": return c.quickSteps;
    case "PLANNER": return c.ifThenPlans;
    case "GOAL_GETTER": return c.weeklyGoalMet ? 1 : 0;
    default: return 0;
  }
}

export function newlyEarned(c: MilestoneContext, earned: Set<string>): string[] {
  return MILESTONES.filter((m) => !earned.has(m.code) && milestoneProgress(m.code, c) >= m.target).map((m) => m.code);
}

const UNIT: Record<string, string> = {
  FIRST_STEP: "step", ON_A_ROLL: "day", WEEK_WARRIOR: "day", UNSTOPPABLE: "day", FIRST_SKILL_MASTERED: "skill",
  BRANCH_COMPLETE: "branch", HALFWAY_THERE: "% fit", ALMOST_READY: "% fit", ROLE_READY: "% fit", PROOF_BUILDER: "proof",
  QUICK_LEARNER: "quick step", PLANNER: "plan",
};

/** Goal gradient: the closest unearned milestone with a human label ("2 steps to Branch Complete"). */
export function nextMilestone(c: MilestoneContext, earned: Set<string>) {
  const cands = MILESTONES.filter((m) => !earned.has(m.code) && UNIT[m.code]).map((m) => {
    const cur = milestoneProgress(m.code, c);
    return { code: m.code, title: m.title, icon: m.icon, current: Math.min(cur, m.target), target: m.target, ratio: Math.min(1, cur / m.target), remaining: Math.max(0, m.target - cur) };
  });
  const open = cands.filter((c) => c.ratio < 1);
  open.sort((a, b) => b.ratio - a.ratio || a.remaining - b.remaining);
  const n = open[0];
  if (!n) return null;
  const unit = UNIT[n.code];
  const plural = unit.startsWith("%") || n.remaining === 1 ? unit : `${unit}s`;
  return { ...n, label: `${n.remaining}${unit.startsWith("%") ? "" : " "}${plural} to ${n.title}` };
}
