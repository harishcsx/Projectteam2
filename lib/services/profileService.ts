/** DB orchestration for student profiles: extract -> normalise -> evidence -> UserSkill. */
import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/db";
import { extractProfile } from "@/lib/ai/extractor";
import type { ProfileForm } from "@/lib/ai/schema";
import { aggregateEvidence, completeness } from "@/lib/engine/evidence";
import { mentionsToEvidence } from "@/lib/engine/profile";
import type { EvidenceItem, ProfileView, StoredEvidenceType } from "@/lib/engine/types";
import { getCatalog } from "./catalog";

export async function loadProfileView(userId: string, db: PrismaClient = defaultPrisma): Promise<ProfileView> {
  const [skills, evidence, profile] = await Promise.all([
    db.userSkill.findMany({ where: { userId } }),
    db.evidence.findMany({ where: { userId }, select: { id: true, skillId: true } }),
    db.studentProfile.findUnique({ where: { userId } }),
  ]);
  const ev = new Map<string, string[]>();
  for (const e of evidence) ev.set(e.skillId, [...(ev.get(e.skillId) ?? []), e.id]);
  return {
    skills: new Map(
      skills.map((s) => [s.skillId, { skillId: s.skillId, state: s.state, level: s.level, confidence: s.confidence, mastery: s.mastery, evidenceIds: ev.get(s.skillId) ?? [] }]),
    ),
    interests: profile?.interests ?? [],
    riasec: profile?.riasec,
  };
}

/** Recompute UserSkill rows from ALL evidence (profile + in-app), preserving earned mastery. */
export async function recomputeUserSkills(userId: string, db: PrismaClient = defaultPrisma) {
  const [evidence, existing] = await Promise.all([db.evidence.findMany({ where: { userId } }), db.userSkill.findMany({ where: { userId } })]);
  const prev = new Map(existing.map((s) => [s.skillId, { mastery: s.mastery }]));
  const items: EvidenceItem[] = evidence.map((e) => ({ id: e.id, skillId: e.skillId, type: e.type as StoredEvidenceType, sourceText: e.sourceText, weight: e.weight, level: levelFromSource(e.sourceText) }));
  const agg = aggregateEvidence(items, prev);
  await db.$transaction([
    db.userSkill.deleteMany({ where: { userId, skillId: { notIn: [...agg.keys()] } } }),
    ...[...agg.values()].map((s) =>
      db.userSkill.upsert({
        where: { userId_skillId: { userId, skillId: s.skillId } },
        create: { userId, skillId: s.skillId, state: s.state, level: s.level, confidence: s.confidence, mastery: s.mastery },
        update: { state: s.state, level: s.level, confidence: s.confidence, mastery: s.mastery },
      }),
    ),
  ]);
  return agg;
}

/** In-app evidence stores its level as a "[L2]" prefix in sourceText. */
export function levelFromSource(src: string): number | undefined {
  const m = /^\[L(\d)\]/.exec(src);
  return m ? Number(m[1]) : undefined;
}

export interface AnalyzeInput {
  text?: string | null;
  form?: ProfileForm | null;
}

export async function analyzeAndSave(userId: string, input: AnalyzeInput, opts: { allowLLM?: boolean; db?: PrismaClient; externalId?: string } = {}) {
  const db = opts.db ?? defaultPrisma;
  const catalog = await getCatalog(db);
  const { extraction, source } = await extractProfile(input, catalog, { allowLLM: opts.allowLLM });
  const { evidence, flags } = mentionsToEvidence(extraction, catalog);

  await db.$transaction([
    db.evidence.deleteMany({ where: { userId, origin: "PROFILE" } }),
    db.evidence.createMany({ data: evidence.map((e) => ({ userId, skillId: e.skillId, type: e.type, sourceText: e.sourceText, weight: e.weight, origin: "PROFILE" })) }),
  ]);
  const agg = await recomputeUserSkills(userId, db);
  agg.forEach((s) => s.conflict && flags.push(`conflict:${catalog.skillById.get(s.skillId)?.name}`));

  const form = input.form;
  const bio = form?.bio ?? input.text ?? null;
  const positive = [...agg.values()].filter((s) => s.state !== "STATED_ABSENT").length;
  const comp = completeness({
    bio,
    degree: extraction.degree,
    branch: extraction.branch,
    year: extraction.year,
    skillsCount: positive,
    projectsCount: extraction.projects.length,
    certsCount: extraction.certifications.length,
    internshipsCount: extraction.internships.length,
    interestsCount: extraction.interests.length,
  });
  const data = {
    degree: extraction.degree ?? null,
    branch: extraction.branch ?? null,
    year: extraction.year ?? null,
    bio: form?.bio ?? (input.text ? input.text.slice(0, 600) : null),
    rawText: input.text ?? JSON.stringify(form ?? {}),
    interests: extraction.interests.map((i) => i.toLowerCase()),
    completeness: comp,
    flags,
  };
  const profile = await db.studentProfile.upsert({
    where: { userId },
    create: { userId, externalId: opts.externalId, ...data },
    update: { ...data, ...(opts.externalId ? { externalId: opts.externalId } : {}) },
  });
  return { profile, source, flags, skillsFound: positive, evidenceCount: evidence.length };
}
