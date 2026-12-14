/**
 * Value-of-information question picker: ask about the UNKNOWN skills whose answer
 * would move the top-role ranking the most.
 */
import { CLARIFY } from "@/lib/config/weights";
import { getSkill } from "./evidence";
import { rankRoles } from "./match";
import type { Catalog, ProfileView, UserSkillView } from "./types";
import { r3 } from "./types";

export interface ClarifyQuestion {
  skillId: string;
  name: string;
  impact: number;
  question: string;
  options: ["yes", "some", "no"];
}

function withSkill(profile: ProfileView, v: UserSkillView): ProfileView {
  const skills = new Map(profile.skills);
  skills.set(v.skillId, v);
  return { ...profile, skills };
}

export function pickClarifyQuestions(catalog: Catalog, profile: ProfileView, max = CLARIFY.maxQuestions): ClarifyQuestion[] {
  const base = rankRoles(catalog, profile);
  const top = base.slice(0, CLARIFY.topK);
  const candidates = new Set<string>();
  for (const r of top) for (const b of r.breakdown) if (getSkill(profile.skills, b.skillId).state === "UNKNOWN") candidates.add(b.skillId);

  const scored = [...candidates].map((skillId) => {
    const present = rankRoles(catalog, withSkill(profile, { skillId, state: "EVIDENCED", level: 2, confidence: 0.7, mastery: 0.5, evidenceIds: [] }));
    const absent = rankRoles(catalog, withSkill(profile, { skillId, state: "STATED_ABSENT", level: 0, confidence: 0, mastery: 0, evidenceIds: [] }));
    const rankOf = (list: typeof base, id: string) => list.findIndex((r) => r.roleId === id);
    const roleIds = new Set([...present.slice(0, CLARIFY.topK), ...absent.slice(0, CLARIFY.topK)].map((r) => r.roleId));
    let impact = 0;
    roleIds.forEach((id) => {
      impact += Math.abs(rankOf(present, id) - rankOf(absent, id));
      impact += Math.abs((present.find((r) => r.roleId === id)?.fit.point ?? 0) - (absent.find((r) => r.roleId === id)?.fit.point ?? 0));
    });
    const name = catalog.skillById.get(skillId)?.name ?? skillId;
    return { skillId, name, impact: r3(impact), question: `Have you used ${name} (in a course, project or job)?`, options: ["yes", "some", "no"] as ["yes", "some", "no"] };
  });
  return scored
    .filter((q) => q.impact > 0)
    .sort((a, b) => b.impact - a.impact || a.name.localeCompare(b.name))
    .slice(0, max);
}
