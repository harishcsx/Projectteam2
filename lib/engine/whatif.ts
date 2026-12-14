/** What-if: simulate completing resources (evidence 0.8 at resource level) and return new fit ranges. */
import { EVIDENCE_WEIGHTS } from "@/lib/config/weights";
import { getSkill } from "./evidence";
import { rankRoles, roleFit } from "./match";
import type { Catalog, ProfileView, Range } from "./types";
import { r3 } from "./types";

export function simulateCompletion(profile: ProfileView, resourceIds: string[], catalog: Catalog): ProfileView {
  const skills = new Map(profile.skills);
  for (const rid of resourceIds) {
    const res = catalog.resources.find((r) => r.id === rid);
    if (!res) continue;
    const cur = getSkill(skills, res.skillId);
    const conf = r3(1 - (1 - cur.confidence) * (1 - EVIDENCE_WEIGHTS.STEP_COMPLETED));
    skills.set(res.skillId, {
      ...cur,
      state: "EVIDENCED",
      confidence: conf,
      level: Math.max(cur.level, res.level),
      mastery: Math.max(cur.mastery, conf * 0.85),
    });
  }
  return { ...profile, skills };
}

export interface WhatIfResult {
  roleId: string;
  title: string;
  before: Range;
  after: Range;
}

export function whatIf(catalog: Catalog, profile: ProfileView, resourceIds: string[], roleIds?: string[]): WhatIfResult[] {
  const after = simulateCompletion(profile, resourceIds, catalog);
  const roles = roleIds?.length ? catalog.roles.filter((r) => roleIds.includes(r.id)) : rankRoles(catalog, profile).slice(0, 3).map((f) => catalog.roles.find((r) => r.id === f.roleId)!);
  return roles.map((r) => ({
    roleId: r.id,
    title: r.title,
    before: roleFit(r, catalog, profile).fit,
    after: roleFit(r, catalog, after).fit,
  }));
}
