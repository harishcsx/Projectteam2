/**
 * Realistic history for student@demo.com, produced by the real event pipeline
 * (mastery, evidence, pace, bandit, re-plans), then spread over the last 14 days:
 * 3 steps DONE + 1 IN_PROGRESS, a broken run, a freeze used, current streak 6
 * (last active yesterday, so completing a step today reaches 7), 3 earned milestones.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { addDays, applyActivity, istDate, levelFor, type StreakState } from "../lib/engine/progress";
import { generatePath, type HistoryEntry } from "../lib/services/pathService";
import { handleStepEvent } from "../lib/services/adaptService";
import { recomputeUserSkills } from "../lib/services/profileService";
import { invalidateCatalog } from "../lib/services/catalog";

const DEMO_EMAIL = "student@demo.com";
const TARGET_ROLE = "Backend Developer";

export async function seedDemoHistory(db: PrismaClient) {
  const user = await db.user.findUnique({ where: { email: DEMO_EMAIL } });
  const role = await db.jobRole.findUnique({ where: { title: TARGET_ROLE } });
  if (!user || !role) return;
  const userId = user.id;

  // reset so the seed is idempotent
  await db.learningPath.deleteMany({ where: { userId } });
  await db.taskEvent.deleteMany({ where: { userId } });
  await db.dailyActivity.deleteMany({ where: { userId } });
  await db.userMilestone.deleteMany({ where: { userId } });
  await db.evidence.deleteMany({ where: { userId, origin: "APP" } });
  await db.userSkill.deleteMany({ where: { userId } }); // drop mastery earned in a previous seed run
  await db.studentProfile.update({ where: { userId }, data: { paceFactor: 1, riasec: "IRC" } });
  await db.streak.upsert({ where: { userId }, create: { userId }, update: { current: 0, best: 0, lastActiveDate: null, freezes: 1, resets: 0, weeklyGoalMinutes: 180 } });
  await db.user.update({ where: { id: userId }, data: { xp: 0, level: 1 } });
  await recomputeUserSkills(userId, db);
  invalidateCatalog();

  const today = istDate();
  const day = (n: number) => addDays(today, n);
  const at = (n: number, h = 19) => new Date(`${day(n)}T${String(h).padStart(2, "0")}:30:00+05:30`);

  const path = await generatePath(userId, role.id, db);
  await db.learningPath.update({ where: { id: path.id }, data: { createdAt: at(-8, 18) } });

  // 3 completed steps + 1 in progress, through the real adapt pipeline
  const doneDays = [-6, -3, -1];
  for (let i = 0; i < 3; i++) {
    const step = await db.pathStep.findFirst({ where: { pathId: path.id, status: "AVAILABLE" }, orderBy: { order: "asc" }, include: { resource: true } });
    if (!step) break;
    if (step.resource?.type === "QUIZ") await handleStepEvent(userId, step.id, "QUIZ_PASSED", { score: 4 + (i % 2) });
    else await handleStepEvent(userId, step.id, "COMPLETED", { actualMinutes: Math.round((step.resource?.hours ?? 2) * 60 * 0.8), selfRating: 4 + (i % 2) });
    await db.pathStep.update({ where: { id: step.id }, data: { startedAt: at(doneDays[i] - 1), completedAt: at(doneDays[i]), ifThenPlan: i < 2 ? "If it is 7pm after dinner, then I will study for 30 minutes" : null } });
    await db.taskEvent.updateMany({ where: { stepId: step.id }, data: { createdAt: at(doneDays[i]) } });
  }
  const next =
    (await db.pathStep.findFirst({ where: { pathId: path.id, status: "AVAILABLE", resource: { type: { not: "QUIZ" } } }, orderBy: { order: "asc" } })) ??
    (await db.pathStep.findFirst({ where: { pathId: path.id, status: "AVAILABLE" }, orderBy: { order: "asc" } }));
  if (next) {
    await handleStepEvent(userId, next.id, "STARTED", { minutes: 40 });
    await db.pathStep.update({ where: { id: next.id }, data: { startedAt: at(-1, 21), ifThenPlan: "If it is Saturday morning, then I will finish this module" } });
    await db.taskEvent.updateMany({ where: { stepId: next.id }, data: { createdAt: at(-1, 21) } });
  }

  // spread path history over the past week
  const p = await db.learningPath.findUnique({ where: { id: path.id } });
  const hist = ((p?.history ?? []) as HistoryEntry[]).map((h, i) => ({ ...h, at: at([-8, ...doneDays][i] ?? -1, 18 + (i % 3)).toISOString() }));
  await db.learningPath.update({ where: { id: path.id }, data: { history: hist as unknown as Prisma.InputJsonValue } });
  await db.evidence.updateMany({ where: { userId, origin: "APP" }, data: { createdAt: at(-3) } });

  // 14 days of activity: a 3-day run, a 3-day break (reset), then a 6-day run with one freeze
  await db.dailyActivity.deleteMany({ where: { userId } });
  const plan: { d: number; minutes: number; xp: number }[] = [
    { d: -13, minutes: 35, xp: 20 },
    { d: -12, minutes: 25, xp: 15 },
    { d: -11, minutes: 50, xp: 30 },
    { d: -7, minutes: 20, xp: 15 },
    { d: -6, minutes: 45, xp: 35 },
    { d: -4, minutes: 30, xp: 20 },
    { d: -3, minutes: 60, xp: 45 },
    { d: -2, minutes: 25, xp: 15 },
    { d: -1, minutes: 70, xp: 120 },
  ];
  let s: StreakState = { current: 0, best: 0, lastActiveDate: null, freezes: 1 };
  let resets = 0;
  const freezeDays: string[] = [];
  for (const a of plan) {
    const r = applyActivity(s, day(a.d));
    if (r.reset) resets++;
    freezeDays.push(...r.freezeDates);
    s = r.streak;
    await db.dailyActivity.create({ data: { userId, date: day(a.d), minutes: a.minutes, xp: a.xp, actions: 1 + Math.round(a.minutes / 30), qualifying: true } });
  }
  for (const f of freezeDays) await db.dailyActivity.upsert({ where: { userId_date: { userId, date: f } }, create: { userId, date: f, freezeUsed: true }, update: { freezeUsed: true } });
  await db.streak.update({ where: { userId }, data: { ...s, resets } });

  // exactly 3 earned milestones, already celebrated
  await db.userMilestone.deleteMany({ where: { userId } });
  const codes: [string, number][] = [["FIRST_STEP", -6], ["ON_A_ROLL", -5], ["COMEBACK", -7]];
  let milestoneXp = 0;
  for (const [code, d] of codes) {
    const m = await db.milestone.findUnique({ where: { code } });
    if (!m) continue;
    milestoneXp += m.xp;
    await db.userMilestone.create({ data: { userId, milestoneId: m.id, achievedAt: at(d, 20), seen: true } });
  }
  const xp = plan.reduce((t, a) => t + a.xp, 0) + milestoneXp;
  await db.user.update({ where: { id: userId }, data: { xp, level: levelFor(xp) } });
  console.log(`demo history: streak ${s.current} (freezes ${s.freezes}, used on ${freezeDays.join(", ") || "-"}), ${xp} XP, 3 milestones`);
}
