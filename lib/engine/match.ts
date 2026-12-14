/**
 * Role fit with an honest {low, point, high} range and a per-skill breakdown.
 * Fit = 0.65·Required + 0.20·Preferred + 0.15·InterestFit (importance-weighted averages).
 */
import { FIT } from "@/lib/config/weights";
import { INTEREST_KEYWORDS } from "@/lib/config/interests";
import { getSkill } from "./evidence";
import type { Catalog, ProfileView, Range, RoleDef, RoleSkillDef, SkillState } from "./types";
import { clamp01, r3 } from "./types";

export type CoverageStatus = "MET" | "BELOW_LEVEL" | "BRIDGE" | "UNKNOWN" | "STATED_ABSENT";

export interface SkillFit {
  skillId: string;
  name: string;
  kind: "REQUIRED" | "PREFERRED";
  reqLevel: number;
  importance: number;
  state: SkillState;
  userLevel: number;
  confidence: number;
  mastery: number;
  coverage: Range;
  status: CoverageStatus;
  bridgeFrom?: { skillId: string; name: string; confidence: number };
  evidenceIds: string[];
}

export interface RoleFit {
  roleId: string;
  title: string;
  domain: string;
  fit: Range;
  required: Range;
  preferred: Range;
  interest: Range;
  evidenceStrength: number; // importance-weighted mean confidence over the role's skills
  breakdown: SkillFit[];
}

/** Adjacent = direct prerequisite or direct dependent, used for "bridge" credit. */
function bestBridge(skillId: string, catalog: Catalog, profile: ProfileView) {
  const adj = [...(catalog.skillById.get(skillId)?.prereqs ?? []), ...(catalog.dependents.get(skillId) ?? [])];
  let best: { skillId: string; name: string; confidence: number } | undefined;
  for (const a of adj) {
    const us = getSkill(profile.skills, a);
    if ((us.state === "EVIDENCED" || us.state === "INFERRED") && us.confidence > (best?.confidence ?? 0))
      best = { skillId: a, name: catalog.skillById.get(a)?.name ?? a, confidence: us.confidence };
  }
  return best;
}

export function skillCoverage(rs: RoleSkillDef, catalog: Catalog, profile: ProfileView): SkillFit {
  const us = getSkill(profile.skills, rs.skillId);
  const base = {
    skillId: rs.skillId,
    name: catalog.skillById.get(rs.skillId)?.name ?? rs.skillId,
    kind: rs.kind,
    reqLevel: rs.level,
    importance: rs.importance,
    state: us.state,
    userLevel: us.level,
    confidence: us.confidence,
    mastery: us.mastery,
    evidenceIds: us.evidenceIds,
  };
  if (us.state === "STATED_ABSENT") return { ...base, coverage: { low: 0, point: 0, high: 0 }, status: "STATED_ABSENT" };

  if (us.state === "EVIDENCED" || us.state === "INFERRED") {
    const ratio = Math.min(1, us.level / rs.level);
    // mastery gained in-app also counts as confidence in the skill
    const conf = Math.max(us.confidence, us.mastery);
    const bridge = bestBridge(rs.skillId, catalog, profile);
    const b = bridge ? FIT.bridgeFactor * bridge.confidence : 0;
    const v = r3(Math.max(conf * ratio, b));
    if (us.state === "INFERRED") {
      // weak, indirect signal: never worse than knowing nothing
      return { ...base, coverage: { low: v, point: r3(Math.max(v, FIT.unknown.point)), high: FIT.unknown.high }, status: "BELOW_LEVEL", bridgeFrom: b > conf * ratio ? bridge : undefined };
    }
    const high = r3(Math.max(v, ratio));
    return { ...base, coverage: { low: v, point: v, high }, status: ratio >= 1 && conf >= 0.7 ? "MET" : "BELOW_LEVEL" };
  }

  const bridge = bestBridge(rs.skillId, catalog, profile);
  if (bridge) {
    const b = r3(FIT.bridgeFactor * bridge.confidence);
    return { ...base, coverage: { low: b, point: r3(Math.max(b, FIT.unknown.point)), high: FIT.unknown.high }, status: "BRIDGE", bridgeFrom: bridge };
  }
  return { ...base, coverage: { ...FIT.unknown }, status: "UNKNOWN" };
}

function weighted(list: SkillFit[]): Range {
  const tw = list.reduce((s, x) => s + x.importance, 0);
  if (!tw) return { low: 0, point: 0, high: 0 };
  const sum = (k: keyof Range) => r3(list.reduce((s, x) => s + x.importance * x.coverage[k], 0) / tw);
  return { low: sum("low"), point: sum("point"), high: sum("high") };
}

/** RIASEC similarity: role code letters weighted 3/2/1, matched against the user's code letters weighted 3/2/1. */
export function riasecSimilarity(user: string, role: string): number {
  const w = [3, 2, 1];
  let s = 0;
  for (let i = 0; i < role.length; i++) {
    const j = user.indexOf(role[i]);
    if (j >= 0) s += w[i] * w[j];
  }
  return clamp01(s / 14); // max = 3*3 + 2*2 + 1*1
}

export function interestFit(role: RoleDef, profile: ProfileView): Range {
  const kw = profile.interests.map((i) => i.toLowerCase().trim()).filter(Boolean);
  const kwHit = kw.some((k) => (INTEREST_KEYWORDS[k] ?? []).includes(role.title));
  if (profile.riasec) {
    const s = riasecSimilarity(profile.riasec, role.riasec);
    const p = clamp01(kwHit ? 0.7 * s + 0.3 : s);
    return { low: r3(p), point: r3(p), high: r3(p) };
  }
  if (kw.length) {
    const p = kwHit ? 0.8 : 0.4;
    return { low: p - 0.1, point: p, high: p + 0.1 };
  }
  return { ...FIT.interestNeutral };
}

export function roleFit(role: RoleDef, catalog: Catalog, profile: ProfileView): RoleFit {
  const breakdown = role.skills.map((rs) => skillCoverage(rs, catalog, profile));
  const required = weighted(breakdown.filter((b) => b.kind === "REQUIRED"));
  const prefList = breakdown.filter((b) => b.kind === "PREFERRED");
  const preferred = prefList.length ? weighted(prefList) : required;
  const interest = interestFit(role, profile);
  const comb = (k: keyof Range) => r3(clamp01(FIT.wRequired * required[k] + FIT.wPreferred * preferred[k] + FIT.wInterest * interest[k]));
  const tw = breakdown.reduce((s, b) => s + b.importance, 0) || 1;
  const evidenceStrength = r3(breakdown.reduce((s, b) => s + b.importance * b.confidence, 0) / tw);
  return {
    roleId: role.id,
    title: role.title,
    domain: role.domain,
    fit: { low: comb("low"), point: comb("point"), high: comb("high") },
    required,
    preferred,
    interest,
    evidenceStrength,
    breakdown,
  };
}

/** All roles ranked by point fit (ties: higher low bound first). */
export function rankRoles(catalog: Catalog, profile: ProfileView): RoleFit[] {
  return catalog.roles
    .map((r) => roleFit(r, catalog, profile))
    .sort((a, b) => b.fit.point - a.fit.point || b.fit.low - a.fit.low || a.title.localeCompare(b.title));
}
