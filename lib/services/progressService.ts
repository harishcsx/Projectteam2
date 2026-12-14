/** Streaks, XP, weekly goal, heatmap and milestones: DB side of lib/engine/progress.ts. */
import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/db";
import { MILESTONES } from "@/lib/config/milestones";
import { PROGRESS, TREE } from "@/lib/config/weights";
import {
  applyActivity,
  displayStreak,
  heatmap,
  istDate,
  levelFor,
  levelProgress,
  newlyEarned,
  nextMilestone,
  weeklyMinutes,
  type MilestoneContext,
} from "@/lib/engine/progress";
import { rankRoles } from "@/lib/engine/match";
import { completedBranches } from "@/lib/engine/tree";
import { getCatalog } from "./catalog";
import { loadProfileView } from "./profileService";

export interface ActivityInput {
  xp: number;
  minutes?: number;
  qualifying: boolean;
  date?: string; // override for seeding
}

/** Records activity for today (IST), updates streak and XP. Returns streak effects. */
export async function recordActivity(userId: string, a: ActivityInput, db: PrismaClient = defaultPrisma) {
  const today = a.date ?? istDate();
  const streak = (await db.streak.findUnique({ where: { userId } })) ?? (await db.streak.create({ data: { userId } }));
  await db.dailyActivity.upsert({
    where: { userId_date: { userId, date: today } },
    create: { userId, date: today, xp: a.xp, minutes: a.minutes ?? 0, actions: 1, qualifying: a.qualifying },
    update: { xp: { increment: a.xp }, minutes: { increment: a.minutes ?? 0 }, actions: { increment: 1 }, ...(a.qualifying ? { qualifying: true } : {}) },
  });
  let effects = { comeback: false, freezeDates: [] as string[], freezeEarned: false, extended: false };
  if (a.qualifying) {
    const r = applyActivity({ current: streak.current, best: streak.best, lastActiveDate: streak.lastActiveDate, freezes: streak.freezes }, today);
    if (r.changed) {
      await db.streak.update({ where: { userId }, data: { ...r.streak, resets: r.reset ? { increment: 1 } : undefined } });
      for (const d of r.freezeDates)
        await db.dailyActivity.upsert({ where: { userId_date: { userId, date: d } }, create: { userId, date: d, freezeUsed: true }, update: { freezeUsed: true } });
      effects = { comeback: r.comeback, freezeDates: r.freezeDates, freezeEarned: r.freezeEarned, extended: true };
    }
  }
  if (a.xp) {
    const u = await db.user.update({ where: { id: userId }, data: { xp: { increment: a.xp } } });
    await db.user.update({ where: { id: userId }, data: { level: levelFor(u.xp) } });
  }
  return effects;
}

export async function milestoneContext(userId: string, opts: { comeback?: boolean } = {}, db: PrismaClient = defaultPrisma): Promise<MilestoneContext> {
  const today = istDate();
  const [catalog, profile, steps, streak, evidenceCount, acts, ifThen] = await Promise.all([
    getCatalog(db),
    loadProfileView(userId, db),
    db.pathStep.findMany({ where: { path: { userId }, status: "DONE" }, include: { resource: true } }),
    db.streak.findUnique({ where: { userId } }),
    db.evidence.count({ where: { userId, weight: { gt: 0 } } }),
    db.dailyActivity.findMany({ where: { userId, date: { gte: istDate(new Date(Date.now() - 8 * 86400000)) } } }),
    db.pathStep.count({ where: { path: { userId }, ifThenPlan: { not: null }, NOT: { ifThenPlan: "" } } }),
  ]);
  const quickSteps = steps.filter((s) => s.actualMinutes && s.resource && s.actualMinutes / (s.resource.hours * 60) < PROGRESS.quickLearnerPace).length;
  const top = rankRoles(catalog, profile)[0];
  return {
    stepsCompleted: steps.length,
    streakCurrent: streak ? displayStreak(streak, today) : 0,
    comeback: !!opts.comeback,
    masteredCount: [...profile.skills.values()].filter((s) => s.mastery >= TREE.masteredAt).length,
    branchesComplete: completedBranches(profile, catalog).length,
    topRolePoint: top?.fit.point ?? 0,
    evidenceCount,
    quickSteps,
    ifThenPlans: ifThen,
    weeklyGoalMet: weeklyMinutes(acts, today) >= (streak?.weeklyGoalMinutes ?? PROGRESS.defaultWeeklyGoal),
  };
}

/** Awards any newly met milestones (+their XP). Returns their titles. */
export async function evaluateMilestones(userId: string, opts: { comeback?: boolean } = {}, db: PrismaClient = defaultPrisma) {
  const [ctx, earnedRows, catalog] = await Promise.all([
    milestoneContext(userId, opts, db),
    db.userMilestone.findMany({ where: { userId }, include: { milestone: true } }),
    db.milestone.findMany(),
  ]);
  const earned = new Set(earnedRows.map((e) => e.milestone.code));
  const codes = newlyEarned(ctx, earned);
  const won: { code: string; title: string; xp: number }[] = [];
  for (const code of codes) {
    const m = catalog.find((x) => x.code === code);
    if (!m) continue;
    await db.userMilestone.create({ data: { userId, milestoneId: m.id } });
    const u = await db.user.update({ where: { id: userId }, data: { xp: { increment: m.xp } } });
    await db.user.update({ where: { id: userId }, data: { level: levelFor(u.xp) } });
    won.push({ code, title: m.title, xp: m.xp });
  }
  return won;
}

export async function getProgress(userId: string, db: PrismaClient = defaultPrisma) {
  const today = istDate();
  // award anything already met (e.g. mastery from a profile update) so the view is consistent
  await evaluateMilestones(userId, {}, db);
  const [user, streak, acts, earnedRows, catalog, ctx] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { xp: true } }),
    db.streak.findUnique({ where: { userId } }),
    db.dailyActivity.findMany({ where: { userId }, orderBy: { date: "asc" } }),
    db.userMilestone.findMany({ where: { userId }, include: { milestone: true } }),
    db.milestone.findMany(),
    milestoneContext(userId, {}, db),
  ]);
  const earned = new Map(earnedRows.map((e) => [e.milestone.code, e]));
  const s = streak ?? { current: 0, best: 0, lastActiveDate: null, freezes: 1, weeklyGoalMinutes: PROGRESS.defaultWeeklyGoal, resets: 0 };
  const current = displayStreak(s, today);
  const order = new Map(MILESTONES.map((m, i) => [m.code, i]));
  return {
    today,
    streak: {
      current,
      best: s.best,
      freezes: s.freezes,
      lastActiveDate: s.lastActiveDate,
      activeToday: s.lastActiveDate === today,
      needsComeback: current === 0 && s.best > 0,
    },
    xp: levelProgress(user?.xp ?? 0),
    weekly: { goal: s.weeklyGoalMinutes, minutes: weeklyMinutes(acts, today) },
    heatmap: heatmap(acts, today),
    totals: { activeDays: acts.filter((a) => a.qualifying).length, minutes: acts.reduce((t, a) => t + a.minutes, 0), freezesUsed: acts.filter((a) => a.freezeUsed).length },
    milestones: catalog
      .sort((a, b) => (order.get(a.code) ?? 99) - (order.get(b.code) ?? 99))
      .map((m) => ({
        id: m.id,
        code: m.code,
        title: m.title,
        description: m.description,
        howTo: m.howTo,
        icon: m.icon,
        xp: m.xp,
        category: m.category,
        earned: earned.has(m.code),
        achievedAt: earned.get(m.code)?.achievedAt ?? null,
        seen: earned.get(m.code)?.seen ?? false,
      })),
    next: nextMilestone(ctx, new Set(earned.keys())),
  };
}
