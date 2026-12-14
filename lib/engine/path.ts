/**
 * Learning path planner.
 * 1. Gap skills of the target role + their unsatisfied prerequisites.
 * 2. Topological constraint: a skill is schedulable once its in-set prereqs are scheduled.
 * 3. Greedy: pick the highest-priority schedulable skill each step.
 * 4. Resource at level = current + 1 (zone of proximal development), ranked by effectiveness, then hours.
 */
import { PATH } from "@/lib/config/weights";
import { getSkill } from "./evidence";
import type { Gap } from "./gaps";
import { ancestorsOf, isSatisfied } from "./tree";
import type { Catalog, ProfileView, ResourceDef } from "./types";
import { r3 } from "./types";
import { effectiveness } from "./adapt";

export interface PlannedStep {
  skillId: string;
  skillName: string;
  resourceId: string | null;
  resourceTitle: string | null;
  targetLevel: number;
  estMinutes: number | null;
  priority: number;
  reason: string;
  status: "AVAILABLE" | "LOCKED";
}

export interface PlanInput {
  gaps: Gap[];
  catalog: Catalog;
  profile: ProfileView;
  paceFactor?: number;
  /** skills already covered by DONE / IN_PROGRESS steps; not re-planned */
  keepSkillIds?: Set<string>;
  /** resources the student skipped; avoided */
  excludeResourceIds?: Set<string>;
  /** -1 = make easier, +1 = skip ahead one level */
  levelAdjust?: Map<string, number>;
  maxSteps?: number;
}

export function chooseResource(
  skillId: string,
  targetLevel: number,
  catalog: Catalog,
  opts: { exclude?: Set<string>; preferQuiz?: boolean } = {},
): ResourceDef | null {
  const pool = catalog.resources.filter((r) => r.skillId === skillId && !opts.exclude?.has(r.id));
  if (opts.preferQuiz) {
    const q = pool.find((r) => r.type === "QUIZ");
    if (q) return q;
  }
  const cands = pool.filter((r) => r.type !== "QUIZ");
  if (!cands.length) return pool[0] ?? null;
  return [...cands].sort(
    (a, b) =>
      Math.abs(a.level - targetLevel) - Math.abs(b.level - targetLevel) ||
      effectiveness(b.alpha, b.beta) - effectiveness(a.alpha, a.beta) ||
      a.hours - b.hours ||
      a.title.localeCompare(b.title),
  )[0];
}

export function planPath(input: PlanInput): PlannedStep[] {
  const { catalog, profile } = input;
  const keep = input.keepSkillIds ?? new Set<string>();
  const pace = input.paceFactor ?? 1;
  const maxSteps = input.maxSteps ?? PATH.maxSteps;

  const priority = new Map<string, number>();
  const reason = new Map<string, string>();
  for (const g of input.gaps) {
    if (keep.has(g.skillId)) continue;
    priority.set(g.skillId, g.priority);
    reason.set(g.skillId, g.reason);
  }
  // unsatisfied prerequisites inherit (slightly higher) priority so they come first
  for (const g of input.gaps) {
    if (keep.has(g.skillId)) continue;
    ancestorsOf([g.skillId], catalog).forEach((a) => {
      if (a === g.skillId || keep.has(a) || isSatisfied(a, profile)) return;
      const p = r3(g.priority * 1.01);
      if ((priority.get(a) ?? -1) < p) {
        priority.set(a, p);
        reason.set(a, `Prerequisite for ${catalog.skillById.get(g.skillId)?.name}.`);
      }
    });
  }

  const set = new Set(priority.keys());
  const scheduled: string[] = [];
  const done = new Set<string>();
  while (scheduled.length < Math.min(maxSteps, set.size)) {
    const ready = [...set].filter(
      (id) => !done.has(id) && (catalog.skillById.get(id)?.prereqs ?? []).every((p) => !set.has(p) || done.has(p)),
    );
    if (!ready.length) break;
    ready.sort((a, b) => priority.get(b)! - priority.get(a)! || (catalog.skillById.get(a)?.name ?? "").localeCompare(catalog.skillById.get(b)?.name ?? ""));
    done.add(ready[0]);
    scheduled.push(ready[0]);
  }

  return scheduled.map((skillId) => {
    const us = getSkill(profile.skills, skillId);
    const gap = input.gaps.find((g) => g.skillId === skillId);
    const adjust = input.levelAdjust?.get(skillId) ?? 0;
    const targetLevel = Math.max(1, Math.min(4, us.level + 1 + adjust));
    // level is already enough but proof is thin -> a quiz proves it fastest
    const preferQuiz = !!gap && gap.userLevel >= gap.reqLevel && adjust === 0;
    const res = chooseResource(skillId, targetLevel, catalog, { exclude: input.excludeResourceIds, preferQuiz });
    const prereqs = catalog.skillById.get(skillId)?.prereqs ?? [];
    return {
      skillId,
      skillName: catalog.skillById.get(skillId)?.name ?? skillId,
      resourceId: res?.id ?? null,
      resourceTitle: res?.title ?? null,
      targetLevel,
      estMinutes: res ? Math.round(res.hours * 60 * pace) : null,
      priority: priority.get(skillId)!,
      reason: reason.get(skillId) ?? "",
      // same rule as the skill tree: unlocked only when every prerequisite is evidenced or mastered
      status: prereqs.every((p) => isSatisfied(p, profile)) ? "AVAILABLE" : "LOCKED",
    };
  });
}
