/**
 * Self-learning and adjustment (pure). The service layer applies these to the DB.
 *  - BKT-lite mastery update
 *  - personal pace factor (EMA)
 *  - difficulty adjustment (easier / skip ahead)
 *  - global resource bandit (Beta(alpha, beta))
 *  - plan diff -> human "what changed and why"
 */
import { ADAPT } from "@/lib/config/weights";
import { r3 } from "./types";

export type AdaptEventKind = "STARTED" | "COMPLETED" | "SKIPPED" | "QUIZ_PASSED" | "QUIZ_FAILED";

export function updateMastery(m: number, kind: AdaptEventKind): number {
  if (kind === "COMPLETED") return r3(m + (1 - m) * ADAPT.learnRateCompletion);
  if (kind === "QUIZ_PASSED") return r3(m + (1 - m) * ADAPT.learnRateQuiz);
  if (kind === "QUIZ_FAILED") return r3(m * ADAPT.quizFailDecay);
  return m;
}

/** ratio = actual / estimated; EMA with alpha 0.3; clamped to a sane band. */
export function updatePace(pace: number, actualMinutes: number, resourceHours: number): { pace: number; ratio: number } {
  const est = Math.max(1, resourceHours * 60);
  const ratio = actualMinutes / est;
  const next = ADAPT.paceEmaAlpha * ratio + (1 - ADAPT.paceEmaAlpha) * pace;
  return { pace: r3(Math.max(ADAPT.paceClamp[0], Math.min(ADAPT.paceClamp[1], next))), ratio: r3(ratio) };
}

export type Difficulty = "EASIER" | "SKIP_AHEAD" | null;
export function difficultyDecision(i: { skipsOnSkill: number; quizFailed: boolean; ratio?: number; rating?: number | null }): Difficulty {
  if (i.quizFailed || i.skipsOnSkill >= ADAPT.skipsBeforeEasier) return "EASIER";
  if (i.ratio !== undefined && i.ratio < ADAPT.fastPace && (i.rating ?? 0) >= ADAPT.fastRating) return "SKIP_AHEAD";
  return null;
}

export function banditUpdate(s: { alpha: number; beta: number }, kind: AdaptEventKind, rating?: number | null): { alpha: number; beta: number } {
  if (kind === "COMPLETED") {
    if ((rating ?? ADAPT.goodRating) >= ADAPT.goodRating) return { alpha: s.alpha + 1, beta: s.beta };
    if ((rating ?? 0) <= ADAPT.badRating) return { alpha: s.alpha, beta: s.beta + 1 };
  }
  if (kind === "SKIPPED") return { alpha: s.alpha, beta: s.beta + 1 };
  if (kind === "QUIZ_PASSED") return { alpha: s.alpha + 1, beta: s.beta };
  if (kind === "QUIZ_FAILED") return { alpha: s.alpha, beta: s.beta + 1 };
  return s;
}

/** Posterior mean, used by the planner for deterministic ranking. */
export const effectiveness = (alpha: number, beta: number) => alpha / (alpha + beta);

/** Thompson sample from Beta(alpha, beta) using two Gamma draws (Marsaglia–Tsang). */
export function thompsonSample(alpha: number, beta: number, rng: () => number = Math.random): number {
  const x = gamma(alpha, rng);
  const y = gamma(beta, rng);
  return x / (x + y);
}
function gamma(k: number, rng: () => number): number {
  if (k < 1) return gamma(k + 1, rng) * Math.pow(rng(), 1 / k);
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number, v: number;
    do {
      const u1 = rng() || 1e-9;
      const u2 = rng();
      x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export interface PlanStepLite {
  skillId: string;
  skillName: string;
  resourceTitle: string | null;
  status: string;
  estMinutes?: number | null;
}

/** Human-readable diff between upcoming steps before and after a re-plan. */
export function diffPlans(before: PlanStepLite[], after: PlanStepLite[]): string[] {
  const out: string[] = [];
  const bMap = new Map(before.map((s) => [s.skillId, s]));
  const aMap = new Map(after.map((s) => [s.skillId, s]));
  for (const s of after) {
    const old = bMap.get(s.skillId);
    if (!old) out.push(`Added ${s.skillName}${s.resourceTitle ? ` (${s.resourceTitle})` : ""}.`);
    else {
      if (old.resourceTitle !== s.resourceTitle && s.resourceTitle) out.push(`${s.skillName}: switched to "${s.resourceTitle}".`);
      if (old.status === "LOCKED" && s.status === "AVAILABLE") out.push(`Unlocked ${s.skillName}.`);
      if (old.estMinutes && s.estMinutes && Math.abs(old.estMinutes - s.estMinutes) >= 10)
        out.push(`${s.skillName}: estimate ${fmtMin(old.estMinutes)} → ${fmtMin(s.estMinutes)} at your pace.`);
    }
  }
  for (const s of before) if (!aMap.has(s.skillId)) out.push(`Removed ${s.skillName} (no longer a gap).`);
  const order = (l: PlanStepLite[]) => l.map((s) => s.skillId).join(",");
  if (!out.length && order(before) !== order(after)) out.push("Re-ordered upcoming steps by priority.");
  return out;
}

export const fmtMin = (m: number) => (m >= 90 ? `~${Math.round(m / 6) / 10}h` : `~${Math.round(m)}m`);
