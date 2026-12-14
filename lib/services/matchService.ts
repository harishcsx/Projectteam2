/** Role matching orchestration: profile from DB + catalog -> engine -> view models. */
import { prisma } from "@/lib/db";
import { computeGaps, type Gap } from "@/lib/engine/gaps";
import { rankRoles, type RoleFit } from "@/lib/engine/match";
import { getCatalog } from "./catalog";
import { loadProfileView } from "./profileService";
import { HttpError } from "@/lib/api";

const slim = (f: RoleFit) => ({ roleId: f.roleId, title: f.title, domain: f.domain, fit: f.fit, required: f.required, preferred: f.preferred, interest: f.interest, evidenceStrength: f.evidenceStrength });

export async function getMatchOverview(userId: string) {
  const [catalog, profile, sp, path] = await Promise.all([
    getCatalog(),
    loadProfileView(userId),
    prisma.studentProfile.findUnique({ where: { userId } }),
    prisma.learningPath.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { roleId: true } }),
  ]);
  const ranked = rankRoles(catalog, profile);
  const hero = ranked.find((r) => r.roleId === path?.roleId) ?? ranked[0];
  const alternates = ranked.filter((r) => r.roleId !== hero.roleId).slice(0, 2);
  const gaps = computeGaps(hero, ranked.slice(0, 5), catalog);
  const strengths = [...profile.skills.values()]
    .filter((s) => s.state === "EVIDENCED")
    .sort((a, b) => Math.max(b.confidence, b.mastery) - Math.max(a.confidence, a.mastery))
    .map((s) => ({ skillId: s.skillId, name: catalog.skillById.get(s.skillId)?.name ?? s.skillId, confidence: s.confidence, mastery: s.mastery, level: s.level }));
  const unknownCount = hero.breakdown.filter((b) => b.status === "UNKNOWN" || b.status === "BRIDGE").length;
  return {
    hasProfile: !!sp,
    completeness: sp?.completeness ?? 0,
    flags: sp?.flags ?? [],
    sparse: (sp?.completeness ?? 0) < 30,
    hero: { ...slim(hero), unknownCount },
    alternates: alternates.map(slim),
    all: ranked.map(slim),
    strengths,
    nextSkills: gaps.slice(0, 3),
    hasPath: !!path,
  };
}

export async function getRoleDetail(userId: string, roleId: string) {
  const [catalog, profile] = await Promise.all([getCatalog(), loadProfileView(userId)]);
  const ranked = rankRoles(catalog, profile);
  const fit = ranked.find((r) => r.roleId === roleId);
  if (!fit) throw new HttpError(404, "Role not found");
  const role = catalog.roles.find((r) => r.id === roleId)!;
  const gaps = computeGaps(fit, ranked.slice(0, 5), catalog);
  const grouped: Record<Gap["state"], Gap[]> = { STATED_ABSENT: [], BELOW_LEVEL: [], BRIDGEABLE: [], NOT_SHOWN_YET: [] };
  for (const g of gaps) grouped[g.state].push(g);
  const evidenceIds = fit.breakdown.flatMap((b) => b.evidenceIds);
  const evidence = await prisma.evidence.findMany({ where: { id: { in: evidenceIds } }, orderBy: { weight: "desc" } });
  const resources = catalog.resources.filter((r) => fit.breakdown.some((b) => b.skillId === r.skillId));
  return {
    role: { id: role.id, title: role.title, domain: role.domain, description: role.description, riasec: role.riasec },
    rank: ranked.findIndex((r) => r.roleId === roleId) + 1,
    fit: slim(fit),
    breakdown: fit.breakdown,
    gaps: grouped,
    evidence: evidence.map((e) => ({ id: e.id, skillId: e.skillId, type: e.type, sourceText: e.sourceText.replace(/^\[L\d\]\s*/, ""), weight: e.weight, origin: e.origin, createdAt: e.createdAt })),
    resources,
  };
}
