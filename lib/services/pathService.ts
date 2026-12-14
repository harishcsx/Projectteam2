/** Learning path persistence: generate, read (with pace-adjusted estimates) and re-plan. */
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/db";
import { HttpError } from "@/lib/api";
import { computeGaps } from "@/lib/engine/gaps";
import { rankRoles } from "@/lib/engine/match";
import { planPath } from "@/lib/engine/path";
import { diffPlans, fmtMin, type PlanStepLite } from "@/lib/engine/adapt";
import { getCatalog } from "./catalog";
import { loadProfileView } from "./profileService";

export type Tuning = { levelAdjust?: Record<string, number>; excludeResourceIds?: string[] };
export type HistoryEntry = { version: number; at: string; trigger: string; changes: string[] };

async function pace(userId: string, db: PrismaClient) {
  return (await db.studentProfile.findUnique({ where: { userId }, select: { paceFactor: true } }))?.paceFactor ?? 1;
}

async function plan(userId: string, roleId: string, tuning: Tuning, keepSkillIds: Set<string>, db: PrismaClient) {
  const [catalog, profile, paceFactor] = await Promise.all([getCatalog(db), loadProfileView(userId, db), pace(userId, db)]);
  const ranked = rankRoles(catalog, profile);
  const fit = ranked.find((r) => r.roleId === roleId);
  if (!fit) throw new HttpError(404, "Role not found");
  const gaps = computeGaps(fit, ranked.slice(0, 5), catalog);
  return planPath({
    gaps,
    catalog,
    profile,
    paceFactor,
    keepSkillIds,
    excludeResourceIds: new Set(tuning.excludeResourceIds ?? []),
    levelAdjust: new Map(Object.entries(tuning.levelAdjust ?? {})),
  });
}

export async function generatePath(userId: string, roleId: string, db: PrismaClient = defaultPrisma) {
  const steps = await plan(userId, roleId, {}, new Set(), db);
  const role = await db.jobRole.findUnique({ where: { id: roleId } });
  return db.learningPath.create({
    data: {
      userId,
      roleId,
      version: 1,
      history: [{ version: 1, at: new Date().toISOString(), trigger: "Path created", changes: [`Planned ${steps.length} steps toward ${role?.title}.`] }],
      steps: {
        create: steps.map((s, i) => ({ skillId: s.skillId, resourceId: s.resourceId, order: i + 1, status: s.status, note: s.reason })),
      },
    },
  });
}

/** Keep DONE / SKIPPED / IN_PROGRESS steps; re-plan the rest; bump version; log what changed. */
export async function replan(pathId: string, trigger: string, extraChanges: string[] = [], db: PrismaClient = defaultPrisma) {
  const path = await db.learningPath.findUnique({ where: { id: pathId }, include: { steps: { include: { resource: true, skill: true } } } });
  if (!path) throw new HttpError(404, "Path not found");
  const paceFactor = await pace(path.userId, db);
  const tuning = (path.tuning ?? {}) as Tuning;
  const kept = path.steps.filter((s) => ["DONE", "SKIPPED", "IN_PROGRESS"].includes(s.status));
  const keepSkillIds = new Set(kept.filter((s) => s.status !== "SKIPPED").map((s) => s.skillId));
  const before: PlanStepLite[] = path.steps
    .filter((s) => s.status === "AVAILABLE" || s.status === "LOCKED")
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ skillId: s.skillId, skillName: s.skill.name, resourceTitle: s.resource?.title ?? null, status: s.status, estMinutes: s.resource ? Math.round(s.resource.hours * 60 * paceFactor) : null }));
  // the "before" estimate should reflect the pace *before* this event; it is passed in via extraChanges when relevant
  const steps = await plan(path.userId, path.roleId, tuning, keepSkillIds, db);
  const after: PlanStepLite[] = steps.map((s) => ({ skillId: s.skillId, skillName: s.skillName, resourceTitle: s.resourceTitle, status: s.status, estMinutes: s.estMinutes }));
  const changes = [...extraChanges, ...diffPlans(before, after)];
  const maxOrder = Math.max(0, ...kept.map((s) => s.order));
  const version = path.version + 1;
  const history = [...((path.history ?? []) as HistoryEntry[]), { version, at: new Date().toISOString(), trigger, changes: changes.length ? changes : ["No changes needed, your plan is still optimal."] }];
  await db.$transaction([
    db.pathStep.deleteMany({ where: { pathId, status: { in: ["AVAILABLE", "LOCKED"] } } }),
    db.pathStep.createMany({ data: steps.map((s, i) => ({ pathId, skillId: s.skillId, resourceId: s.resourceId, order: maxOrder + i + 1, status: s.status, note: s.reason })) }),
    db.learningPath.update({ where: { id: pathId }, data: { version, history: history as unknown as Prisma.InputJsonValue } }),
  ]);
  return { version, changes };
}

export async function getActivePath(userId: string, db: PrismaClient = defaultPrisma) {
  const path = await db.learningPath.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { role: true, steps: { orderBy: { order: "asc" }, include: { skill: true, resource: { include: { stats: true } } } } },
  });
  if (!path) return null;
  const [paceFactor, userSkills] = await Promise.all([pace(userId, db), db.userSkill.findMany({ where: { userId, skillId: { in: path.steps.map((s) => s.skillId) } } })]);
  const mastery = new Map(userSkills.map((u) => [u.skillId, u]));
  return {
    id: path.id,
    version: path.version,
    role: { id: path.role.id, title: path.role.title },
    paceFactor,
    history: ((path.history ?? []) as HistoryEntry[]).slice().reverse(),
    steps: path.steps.map((s) => {
      const est = s.resource ? Math.round(s.resource.hours * 60 * paceFactor) : null;
      return {
        id: s.id,
        order: s.order,
        status: s.status,
        skill: { id: s.skill.id, name: s.skill.name, category: s.skill.category },
        mastery: mastery.get(s.skillId)?.mastery ?? 0,
        skillState: mastery.get(s.skillId)?.state ?? "UNKNOWN",
        resource: s.resource
          ? {
              id: s.resource.id,
              title: s.resource.title,
              provider: s.resource.provider,
              type: s.resource.type,
              level: s.resource.level,
              hours: s.resource.hours,
              cost: s.resource.cost,
              url: s.resource.url,
              effectiveness: s.resource.stats ? s.resource.stats.alpha / (s.resource.stats.alpha + s.resource.stats.beta) : 0.5,
              ratings: s.resource.stats ? Math.round(s.resource.stats.alpha + s.resource.stats.beta - 2) : 0,
            }
          : null,
        estMinutes: est,
        estLabel: est ? fmtMin(est) : null,
        note: s.note,
        ifThenPlan: s.ifThenPlan,
        actualMinutes: s.actualMinutes,
        selfRating: s.selfRating,
        startedAt: s.startedAt,
        completedAt: s.completedAt,
      };
    }),
  };
}
