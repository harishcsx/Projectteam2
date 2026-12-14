/** Cohort-wide views for mentors and admins: built from DB profiles with the same pure engine. */
import { prisma } from "@/lib/db";
import { loadStudents } from "@/lib/data/csv";
import { computeGaps, isGap } from "@/lib/engine/gaps";
import { rankRoles } from "@/lib/engine/match";
import { chooseResource } from "@/lib/engine/path";
import { evaluateProfile } from "@/lib/engine/evaluate";
import { daysBetween, displayStreak, istDate } from "@/lib/engine/progress";
import type { ProfileView } from "@/lib/engine/types";
import { getCatalog } from "./catalog";

async function loadCohort() {
  const users = await prisma.user.findMany({
    where: { role: "STUDENT", profile: { isNot: null } },
    include: { profile: true, skills: true, streak: true },
    orderBy: { name: "asc" },
  });
  return users.map((u) => ({
    user: u,
    profile: {
      skills: new Map(u.skills.map((s) => [s.skillId, { skillId: s.skillId, state: s.state, level: s.level, confidence: s.confidence, mastery: s.mastery, evidenceIds: [] }])),
      interests: u.profile?.interests ?? [],
      riasec: u.profile?.riasec,
    } as ProfileView,
  }));
}

export async function getCohort() {
  const [catalog, cohort] = await Promise.all([getCatalog(), loadCohort()]);
  const today = istDate();
  const cell = new Map<string, { gaps: number; total: number }>(); // `${roleId}|${skillId}`
  const resourceNeed = new Map<string, { count: number; skills: Set<string> }>();
  const students = cohort.map(({ user, profile }) => {
    const ranked = rankRoles(catalog, profile);
    for (const r of ranked.slice(0, 3)) {
      for (const b of r.breakdown) {
        const k = `${r.roleId}|${b.skillId}`;
        const c = cell.get(k) ?? { gaps: 0, total: 0 };
        c.total++;
        if (isGap(b)) c.gaps++;
        cell.set(k, c);
      }
    }
    for (const g of computeGaps(ranked[0], ranked.slice(0, 5), catalog).slice(0, 4)) {
      const res = chooseResource(g.skillId, Math.max(1, g.userLevel + 1), catalog);
      if (!res) continue;
      const e = resourceNeed.get(res.id) ?? { count: 0, skills: new Set() };
      e.count++;
      e.skills.add(g.name);
      resourceNeed.set(res.id, e);
    }
    const s = user.streak;
    const last = s?.lastActiveDate ?? null;
    const inactiveDays = last ? daysBetween(last, today) : null;
    return {
      id: user.id,
      name: user.name,
      externalId: user.profile?.externalId,
      topRole: ranked[0].title,
      fit: ranked[0].fit,
      completeness: user.profile?.completeness ?? 0,
      streak: s ? displayStreak(s, today) : 0,
      lastActiveDate: last,
      inactiveDays,
      nudge: inactiveDays === null || inactiveDays >= 3,
    };
  });
  const roles = catalog.roles.map((r) => ({ id: r.id, title: r.title }));
  const skillIds = [...new Set(catalog.roles.flatMap((r) => r.skills.map((s) => s.skillId)))];
  const rows = skillIds
    .map((sid) => {
      const cells = roles.map((r) => {
        const c = cell.get(`${r.id}|${sid}`);
        return c ? { roleId: r.id, rate: c.gaps / c.total, gaps: c.gaps, total: c.total } : null;
      });
      const totalGaps = cells.reduce((t, c) => t + (c?.gaps ?? 0), 0);
      return { skillId: sid, name: catalog.skillById.get(sid)?.name ?? sid, cells, totalGaps };
    })
    .sort((a, b) => b.totalGaps - a.totalGaps);
  const resources = [...resourceNeed.entries()]
    .map(([id, v]) => {
      const r = catalog.resources.find((x) => x.id === id)!;
      return { id, title: r.title, provider: r.provider, url: r.url, hours: r.hours, type: r.type, students: v.count, skills: [...v.skills] };
    })
    .sort((a, b) => b.students - a.students)
    .slice(0, 10);
  return { roles, rows, resources, students };
}

export async function runBatch() {
  const [catalog, cohort] = await Promise.all([getCatalog(), loadCohort()]);
  const started = Date.now();
  const { issues } = loadStudents();
  const rows = cohort.map(({ user, profile }) => {
    try {
      const ev = evaluateProfile(catalog, profile);
      const flags = [...(user.profile?.flags ?? [])];
      if (ev.ambiguous) flags.push("ambiguous-top-role");
      if ((user.profile?.completeness ?? 0) < 30) flags.push("sparse-profile");
      return {
        id: user.id,
        externalId: user.profile?.externalId ?? "-",
        name: user.name,
        topRole: ev.top.title,
        second: ev.ranked[1]?.title,
        fit: ev.top.fit,
        completeness: user.profile?.completeness ?? 0,
        pathSteps: ev.path.length,
        gaps: ev.gaps.length,
        flags,
        error: null as string | null,
      };
    } catch (e) {
      return { id: user.id, externalId: user.profile?.externalId ?? "-", name: user.name, topRole: "-", second: undefined, fit: { low: 0, point: 0, high: 0 }, completeness: 0, pathSteps: 0, gaps: 0, flags: ["engine-error"], error: (e as Error).message };
    }
  });
  const dist = new Map<string, number>();
  rows.forEach((r) => dist.set(r.topRole, (dist.get(r.topRole) ?? 0) + 1));
  const buckets = [0, 20, 40, 60, 80].map((lo) => ({ range: `${lo}-${lo + 19 + (lo === 80 ? 1 : 0)}%`, students: rows.filter((r) => r.completeness >= lo && (lo === 80 ? r.completeness <= 100 : r.completeness < lo + 20)).length }));
  return {
    ranAt: new Date().toISOString(),
    ms: Date.now() - started,
    rows,
    malformed: issues,
    summary: {
      students: rows.length,
      errors: rows.filter((r) => r.error).length,
      flagged: rows.filter((r) => r.flags.length).length,
      avgFit: rows.reduce((t, r) => t + r.fit.point, 0) / Math.max(1, rows.length),
      avgCompleteness: rows.reduce((t, r) => t + r.completeness, 0) / Math.max(1, rows.length),
      roleDistribution: [...dist.entries()].map(([role, students]) => ({ role, students })).sort((a, b) => b.students - a.students),
      completeness: buckets,
    },
  };
}
