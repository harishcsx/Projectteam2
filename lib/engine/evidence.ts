/**
 * Evidence weights and noisy-OR confidence. Turns a bag of evidence into per-skill state.
 * Rule: absence of a mention NEVER makes a skill absent. Only an explicit negation does.
 */
import { EVIDENCE_LEVEL, EVIDENCE_WEIGHTS, STATE_THRESHOLDS, type EvidenceType } from "@/lib/config/weights";
import type { EvidenceItem, SkillState, UserSkillView } from "./types";
import { clamp01, r3 } from "./types";

export const weightOf = (t: EvidenceType) => EVIDENCE_WEIGHTS[t];

/** confidence = 1 - Π(1 - w_i) */
export function noisyOr(weights: number[]): number {
  return r3(1 - weights.reduce((acc, w) => acc * (1 - clamp01(w)), 1));
}

/** Initial mastery estimate from confidence and level (0..1). */
export function initialMastery(confidence: number, level: number): number {
  return r3(clamp01(confidence * (0.55 + 0.15 * level)));
}

export function aggregateEvidence(items: EvidenceItem[], previous?: Map<string, { mastery: number }>): Map<string, UserSkillView> {
  const bySkill = new Map<string, EvidenceItem[]>();
  for (const e of items) bySkill.set(e.skillId, [...(bySkill.get(e.skillId) ?? []), e]);
  const out = new Map<string, UserSkillView>();
  bySkill.forEach((list, skillId) => {
    const positives = list.filter((e) => e.type !== "NEGATION" && e.weight > 0);
    const negated = list.some((e) => e.type === "NEGATION");
    const ids = list.map((e) => e.id).filter(Boolean) as string[];
    if (positives.length === 0) {
      if (negated) out.set(skillId, { skillId, state: "STATED_ABSENT", level: 0, confidence: 0, mastery: 0, evidenceIds: ids });
      return;
    }
    const confidence = noisyOr(positives.map((e) => e.weight));
    const level = Math.max(...positives.map((e) => e.level ?? (e.type in EVIDENCE_LEVEL ? EVIDENCE_LEVEL[e.type as EvidenceType] : 1)));
    const state: SkillState = confidence >= STATE_THRESHOLDS.evidencedMinConfidence ? "EVIDENCED" : "INFERRED";
    const prevM = previous?.get(skillId)?.mastery ?? 0;
    out.set(skillId, {
      skillId,
      state,
      level,
      confidence,
      mastery: Math.max(prevM, initialMastery(confidence, level)),
      evidenceIds: ids,
      conflict: negated || undefined,
    });
  });
  return out;
}

export function getSkill(profile: Map<string, UserSkillView>, skillId: string): UserSkillView {
  return profile.get(skillId) ?? { skillId, state: "UNKNOWN", level: 0, confidence: 0, mastery: 0, evidenceIds: [] };
}

/** Profile completeness 0..100 from what the student told us (not from what they know). */
export function completeness(p: {
  bio?: string | null;
  degree?: string | null;
  branch?: string | null;
  year?: number | null;
  skillsCount: number;
  projectsCount: number;
  certsCount: number;
  internshipsCount: number;
  interestsCount: number;
}): number {
  let s = 0;
  if (p.bio && p.bio.trim().length > 20) s += 15;
  if (p.degree) s += 5;
  if (p.branch) s += 5;
  if (p.year) s += 5;
  s += Math.min(20, p.skillsCount * 5);
  s += Math.min(20, p.projectsCount * 10);
  s += Math.min(10, p.certsCount * 10);
  s += Math.min(10, p.internshipsCount * 10);
  s += Math.min(10, p.interestsCount * 5);
  return Math.min(100, s);
}
