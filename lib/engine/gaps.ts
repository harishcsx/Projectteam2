/**
 * Gaps ("Next skills" in the UI) with four states and a priority score:
 * priority = importance × (1 − coverage) × (1 + 0.5 × rolesSharingGap) / sqrt(hours)
 */
import { GAPS } from "@/lib/config/weights";
import type { RoleFit, SkillFit } from "./match";
import type { Catalog } from "./types";
import { r3 } from "./types";

export type GapState = "STATED_ABSENT" | "NOT_SHOWN_YET" | "BELOW_LEVEL" | "BRIDGEABLE";

export interface Gap {
  skillId: string;
  name: string;
  kind: "REQUIRED" | "PREFERRED";
  state: GapState;
  coverage: number;
  importance: number;
  reqLevel: number;
  userLevel: number;
  rolesSharingGap: number;
  hours: number;
  priority: number;
  reason: string;
  bridgeFrom?: string;
}

export const isGap = (b: SkillFit) => b.status !== "MET";

export function gapState(b: SkillFit): GapState {
  switch (b.status) {
    case "STATED_ABSENT":
      return "STATED_ABSENT";
    case "BRIDGE":
      return "BRIDGEABLE";
    case "UNKNOWN":
      return "NOT_SHOWN_YET";
    default:
      return "BELOW_LEVEL";
  }
}

/** Typical hours to close a gap: cheapest non-quiz resource for the skill. */
export function hoursFor(skillId: string, catalog: Catalog): number {
  const hs = catalog.resources.filter((r) => r.skillId === skillId && r.type !== "QUIZ").map((r) => r.hours);
  return hs.length ? Math.min(...hs) : GAPS.defaultHours;
}

function reasonFor(b: SkillFit, state: GapState): string {
  switch (state) {
    case "STATED_ABSENT":
      return `You told us you haven't used ${b.name} yet.`;
    case "BRIDGEABLE":
      return `Not shown yet, but your ${b.bridgeFrom?.name} gives you a head start.`;
    case "NOT_SHOWN_YET":
      return `Not shown yet. If you already have it, add proof.`;
    default:
      return b.userLevel < b.reqLevel
        ? `Shown at level ${b.userLevel}, role expects level ${b.reqLevel}.`
        : `Level is fine; stronger proof (project, certificate, quiz) will raise confidence.`;
  }
}

/**
 * @param fit        the role being analysed
 * @param otherRoles other high-fit roles used to count rolesSharingGap
 */
export function computeGaps(fit: RoleFit, otherRoles: RoleFit[], catalog: Catalog): Gap[] {
  return fit.breakdown
    .filter(isGap)
    .map((b) => {
      const state = gapState(b);
      const shared = otherRoles.filter((r) => r.roleId !== fit.roleId && r.breakdown.some((x) => x.skillId === b.skillId && isGap(x))).length;
      const hours = hoursFor(b.skillId, catalog);
      const coverage = b.coverage.point;
      const priority = r3((b.importance * (1 - coverage) * (1 + GAPS.shareBoost * shared)) / Math.sqrt(Math.max(0.25, hours)));
      return {
        skillId: b.skillId,
        name: b.name,
        kind: b.kind,
        state,
        coverage,
        importance: b.importance,
        reqLevel: b.reqLevel,
        userLevel: b.userLevel,
        rolesSharingGap: shared,
        hours,
        priority,
        reason: reasonFor(b, state),
        bridgeFrom: b.bridgeFrom?.name,
      };
    })
    .sort((a, b) => b.priority - a.priority);
}

export function strengths(fit: RoleFit[]): string[] {
  const s = new Set<string>();
  for (const r of fit) for (const b of r.breakdown) if (b.status === "MET") s.add(b.name);
  return [...s];
}
