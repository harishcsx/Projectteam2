/** Loads the skill/role/resource catalog from the DB into the engine's pure Catalog shape (cached). */
import type { PrismaClient } from "@prisma/client";
import { buildCatalog, type Catalog } from "@/lib/engine/types";
import { prisma as defaultPrisma } from "@/lib/db";

let cached: { at: number; catalog: Catalog } | null = null;
const TTL = 60_000;

export function invalidateCatalog() {
  cached = null;
}

export async function getCatalog(db: PrismaClient = defaultPrisma): Promise<Catalog> {
  if (cached && Date.now() - cached.at < TTL) return cached.catalog;
  const [skills, prereqs, aliases, roles, resources] = await Promise.all([
    db.skill.findMany({ orderBy: { name: "asc" } }),
    db.skillPrerequisite.findMany(),
    db.skillAlias.findMany(),
    db.jobRole.findMany({ include: { skills: true }, orderBy: { title: "asc" } }),
    db.resource.findMany({ include: { stats: true }, orderBy: { title: "asc" } }),
  ]);
  const pre = new Map<string, string[]>();
  for (const p of prereqs) pre.set(p.skillId, [...(pre.get(p.skillId) ?? []), p.prereqSkillId]);
  const catalog = buildCatalog({
    skills: skills.map((s) => ({ id: s.id, name: s.name, category: s.category, prereqs: pre.get(s.id) ?? [] })),
    aliases: aliases.map((a) => ({ alias: a.alias, skillId: a.skillId })),
    roles: roles.map((r) => ({
      id: r.id,
      title: r.title,
      domain: r.domain,
      riasec: r.riasec,
      description: r.description,
      skills: r.skills.map((s) => ({ skillId: s.skillId, kind: s.kind, level: s.level, importance: s.importance })),
    })),
    resources: resources.map((r) => ({
      id: r.id,
      title: r.title,
      provider: r.provider,
      skillId: r.skillId,
      level: r.level,
      type: r.type,
      hours: r.hours,
      cost: r.cost,
      url: r.url,
      alpha: r.stats?.alpha ?? 1,
      beta: r.stats?.beta ?? 1,
    })),
  });
  cached = { at: Date.now(), catalog };
  return catalog;
}
