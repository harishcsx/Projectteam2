/** Pure: extraction mentions -> normalised evidence items + data-quality flags. */
import { EVIDENCE_WEIGHTS } from "@/lib/config/weights";
import type { Extraction } from "@/lib/ai/schema";
import { normalizeSkill } from "./normalize";
import { aggregateEvidence, completeness } from "./evidence";
import type { Catalog, EvidenceItem, ProfileView } from "./types";

const PER_SOURCE = new Set(["INTERNSHIP", "CERTIFICATION", "PROJECT_OUTCOME", "COURSE_COMPLETED"]);

export function mentionsToEvidence(ex: Extraction, catalog: Catalog): { evidence: EvidenceItem[]; flags: string[] } {
  const flags = new Set<string>();
  const seen = new Set<string>();
  const evidence: EvidenceItem[] = [];
  for (const m of ex.mentions) {
    const n = normalizeSkill(m.raw, catalog);
    if (n.status === "unmapped") {
      flags.add(`unmapped:${m.raw.trim()}`);
      continue;
    }
    if (n.status === "ambiguous") {
      flags.add(`ambiguous:${m.raw.trim()}`);
      continue;
    }
    if (n.method === "fuzzy") flags.add(`typo:${m.raw.trim()}→${catalog.skillById.get(n.skillId)?.name}`);
    const type = m.negated ? "NEGATION" : m.evidenceType;
    const key = PER_SOURCE.has(type) ? `${n.skillId}|${type}|${m.sourceText}` : `${n.skillId}|${type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    evidence.push({ skillId: n.skillId, type, sourceText: m.sourceText || m.raw, weight: type === "NEGATION" ? 0 : EVIDENCE_WEIGHTS[type] });
  }
  return { evidence, flags: [...flags] };
}

/** Whole analysis without DB: used by batch-eval and tests. */
export function analyzeExtraction(ex: Extraction, catalog: Catalog, bio?: string | null) {
  const { evidence, flags } = mentionsToEvidence(ex, catalog);
  const skills = aggregateEvidence(evidence);
  skills.forEach((s) => s.conflict && flags.push(`conflict:${catalog.skillById.get(s.skillId)?.name}`));
  const positive = [...skills.values()].filter((s) => s.state !== "STATED_ABSENT").length;
  const comp = completeness({
    bio,
    degree: ex.degree,
    branch: ex.branch,
    year: ex.year,
    skillsCount: positive,
    projectsCount: ex.projects.length,
    certsCount: ex.certifications.length,
    internshipsCount: ex.internships.length,
    interestsCount: ex.interests.length,
  });
  const profile: ProfileView = { skills, interests: ex.interests };
  return { evidence, flags, profile, completeness: comp };
}
