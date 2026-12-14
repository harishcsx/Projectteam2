import type { EvidenceType } from "@/lib/config/weights";

export type SkillState = "EVIDENCED" | "INFERRED" | "UNKNOWN" | "STATED_ABSENT";
export type Range = { low: number; point: number; high: number };

export interface SkillDef {
  id: string;
  name: string;
  category: string;
  prereqs: string[]; // prerequisite skill ids
}

export interface RoleSkillDef {
  skillId: string;
  kind: "REQUIRED" | "PREFERRED";
  level: number;
  importance: number;
}

export interface RoleDef {
  id: string;
  title: string;
  domain: string;
  riasec: string;
  description?: string | null;
  skills: RoleSkillDef[];
}

export interface ResourceDef {
  id: string;
  title: string;
  provider: string;
  skillId: string;
  level: number;
  type: "COURSE" | "PROJECT" | "VIDEO" | "QUIZ";
  hours: number;
  cost: string;
  url: string | null;
  alpha: number;
  beta: number;
}

export interface Catalog {
  skills: SkillDef[];
  skillById: Map<string, SkillDef>;
  skillByName: Map<string, SkillDef>; // lowercase name -> skill
  aliases: Map<string, string>; // lowercase alias -> skill id
  roles: RoleDef[];
  resources: ResourceDef[];
  dependents: Map<string, string[]>; // skill id -> skills that list it as prereq
}

/** Evidence types as stored. NEGATION records an explicit "never used X" (weight 0). */
export type StoredEvidenceType = EvidenceType | "NEGATION";

export interface EvidenceItem {
  id?: string;
  skillId: string;
  type: StoredEvidenceType;
  sourceText: string;
  weight: number;
  level?: number; // explicit level (e.g. resource level for in-app steps)
}

export interface UserSkillView {
  skillId: string;
  state: SkillState;
  level: number;
  confidence: number;
  mastery: number;
  evidenceIds: string[];
  conflict?: boolean; // negated but also positively evidenced
}

export interface ProfileView {
  skills: Map<string, UserSkillView>;
  interests: string[];
  riasec?: string | null;
}

export function buildCatalog(input: { skills: SkillDef[]; aliases: { alias: string; skillId: string }[]; roles: RoleDef[]; resources: ResourceDef[] }): Catalog {
  const skillById = new Map(input.skills.map((s) => [s.id, s]));
  const skillByName = new Map(input.skills.map((s) => [s.name.toLowerCase(), s]));
  const aliases = new Map(input.aliases.map((a) => [a.alias.toLowerCase(), a.skillId]));
  const dependents = new Map<string, string[]>();
  for (const s of input.skills)
    for (const p of s.prereqs) dependents.set(p, [...(dependents.get(p) ?? []), s.id]);
  return { skills: input.skills, skillById, skillByName, aliases, roles: input.roles, resources: input.resources, dependents };
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const r3 = (x: number) => Math.round(x * 1000) / 1000;
