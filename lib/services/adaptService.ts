/**
 * Applies a TaskEvent: mastery (BKT-lite), evidence, pace EMA, bandit stats, difficulty
 * adjustment, re-plan, then streak/XP/milestones. Returns a "what changed and why" list.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/api";
import { EVIDENCE_WEIGHTS, PROGRESS } from "@/lib/config/weights";
import { banditUpdate, difficultyDecision, fmtMin, updateMastery, updatePace, type AdaptEventKind } from "@/lib/engine/adapt";
import { xpForStep } from "@/lib/engine/progress";
import { recomputeUserSkills } from "./profileService";
import { replan, type Tuning } from "./pathService";
import { evaluateMilestones, recordActivity } from "./progressService";
import { invalidateCatalog } from "./catalog";

export interface EventPayload {
  actualMinutes?: number;
  selfRating?: number;
  minutes?: number; // minutes logged on STARTED
  score?: number; // quiz score out of 5
}

export async function handleStepEvent(userId: string, stepId: string, kind: AdaptEventKind, payload: EventPayload) {
  const step = await prisma.pathStep.findUnique({ where: { id: stepId }, include: { path: true, resource: true, skill: true } });
  if (!step || step.path.userId !== userId) throw new HttpError(404, "Step not found");
  if (step.status === "DONE" && kind !== "STARTED") throw new HttpError(409, "Step already completed");
  if (step.status === "LOCKED" && kind !== "SKIPPED") throw new HttpError(409, "This step unlocks once its prerequisites are done");

  const changes: string[] = [];
  const now = new Date();
  const skill = step.skill.name;
  const res = step.resource;
  await prisma.taskEvent.create({ data: { userId, stepId, kind, payload: payload as Prisma.InputJsonValue } });

  const userSkill = await prisma.userSkill.findUnique({ where: { userId_skillId: { userId, skillId: step.skillId } } });
  const m0 = userSkill?.mastery ?? 0;
  let xp = 0;
  let minutes = 0;
  let qualifying = false;
  const tuning = { levelAdjust: {}, excludeResourceIds: [], ...((step.path.tuning ?? {}) as Tuning) } as Required<Tuning>;

  if (kind === "STARTED") {
    if (step.status !== "IN_PROGRESS") await prisma.pathStep.update({ where: { id: stepId }, data: { status: "IN_PROGRESS", startedAt: step.startedAt ?? now } });
    minutes = Math.max(0, Math.round(payload.minutes ?? 0));
    qualifying = minutes >= PROGRESS.qualifyingMinutes;
    xp = qualifying ? Math.round(minutes / 6) : 0;
    changes.push(minutes ? `Logged ${minutes} min on ${skill}.` : `Started ${skill}.`);
  }

  if (kind === "COMPLETED" || kind === "QUIZ_PASSED") {
    const m1 = updateMastery(m0, kind);
    const level = res?.level ?? 2;
    const type = kind === "COMPLETED" ? "STEP_COMPLETED" : "QUIZ_PASSED";
    await prisma.evidence.create({
      data: { userId, skillId: step.skillId, type, origin: "APP", weight: EVIDENCE_WEIGHTS[type], sourceText: `[L${level}] ${kind === "COMPLETED" ? "Completed" : "Passed quiz"}: ${res?.title ?? skill}${payload.score !== undefined ? ` (${payload.score}/5)` : ""}` },
    });
    await recomputeUserSkills(userId);
    // BKT-lite update wins over the evidence-based estimate unless that is already higher
    const recomputed = await prisma.userSkill.findUnique({ where: { userId_skillId: { userId, skillId: step.skillId } } });
    const mFinal = Math.max(m1, recomputed?.mastery ?? 0);
    await prisma.userSkill.update({ where: { userId_skillId: { userId, skillId: step.skillId } }, data: { mastery: mFinal } });
    changes.push(`${skill} mastery ${Math.round(m0 * 100)}% → ${Math.round(mFinal * 100)}%.`);
    minutes = Math.max(0, Math.round(payload.actualMinutes ?? (res ? res.hours * 60 : 0)));
    await prisma.pathStep.update({
      where: { id: stepId },
      data: { status: "DONE", completedAt: now, startedAt: step.startedAt ?? now, actualMinutes: kind === "COMPLETED" ? minutes : step.actualMinutes, selfRating: payload.selfRating ?? null },
    });
    xp = kind === "COMPLETED" ? xpForStep(res?.hours ?? 1) : PROGRESS.xp.quizPassed;
    qualifying = true;

    // quizzes are too short to say anything about learning pace
    if (kind === "COMPLETED" && res && res.type !== "QUIZ" && payload.actualMinutes) {
      const profile = await prisma.studentProfile.findUnique({ where: { userId } });
      const { pace, ratio } = updatePace(profile?.paceFactor ?? 1, payload.actualMinutes, res.hours);
      await prisma.studentProfile.update({ where: { userId }, data: { paceFactor: pace } });
      if (Math.abs(pace - (profile?.paceFactor ?? 1)) >= 0.01)
        changes.push(`Your pace factor is now ${pace.toFixed(2)}× (this step took ${Math.round(ratio * 100)}% of the estimate); all estimates updated.`);
      const decision = difficultyDecision({ skipsOnSkill: 0, quizFailed: false, ratio, rating: payload.selfRating });
      if (decision === "SKIP_AHEAD") {
        const upcoming = await prisma.pathStep.findMany({
          where: { pathId: step.pathId, status: { in: ["AVAILABLE", "LOCKED"] }, resource: { type: { not: "QUIZ" } } },
          take: 1,
          orderBy: { order: "asc" },
          include: { skill: true },
        });
        for (const u of upcoming) tuning.levelAdjust[u.skillId] = 1;
        if (upcoming[0]) changes.push(`Fast finish and a ${payload.selfRating}★ rating: ${upcoming[0].skill.name} now starts one level higher.`);
      }
      // average actual hours for the resource (shared signal)
      const st = await prisma.resourceStats.findUnique({ where: { resourceId: res.id } });
      const n = (st?.alpha ?? 1) + (st?.beta ?? 1) - 1;
      const avg = st?.avgActualHours ? (st.avgActualHours * (n - 1) + payload.actualMinutes / 60) / n : payload.actualMinutes / 60;
      await prisma.resourceStats.update({ where: { resourceId: res.id }, data: { avgActualHours: Math.round(avg * 100) / 100 } }).catch(() => undefined);
    }
  }

  if (kind === "QUIZ_FAILED") {
    const m1 = updateMastery(m0, kind);
    if (userSkill) await prisma.userSkill.update({ where: { userId_skillId: { userId, skillId: step.skillId } }, data: { mastery: m1 } });
    changes.push(`${skill} mastery adjusted ${Math.round(m0 * 100)}% → ${Math.round(m1 * 100)}%. No problem, quizzes show us where to help.`);
    tuning.levelAdjust[step.skillId] = -1;
    // keep the attempt in history; the re-plan inserts an easier learning resource for this skill
    await prisma.pathStep.update({ where: { id: stepId }, data: { status: "SKIPPED", note: `Quiz not passed yet${payload.score !== undefined ? ` (${payload.score}/5)` : ""}` } });
    changes.push(`Added an easier resource for ${skill} before the next quiz.`);
  }

  if (kind === "SKIPPED") {
    await prisma.pathStep.update({ where: { id: stepId }, data: { status: "SKIPPED" } });
    if (res) tuning.excludeResourceIds = [...new Set([...tuning.excludeResourceIds, res.id])];
    const skips = await prisma.pathStep.count({ where: { pathId: step.pathId, skillId: step.skillId, status: "SKIPPED" } });
    const decision = difficultyDecision({ skipsOnSkill: skips, quizFailed: false });
    changes.push(`Skipped "${res?.title ?? skill}". We'll suggest a different resource.`);
    if (decision === "EASIER") {
      tuning.levelAdjust[step.skillId] = -1;
      changes.push(`${skips} skips on ${skill}: switching to an easier level.`);
    }
  }

  // global bandit learning: what works for students rises for everyone
  const quizOnNonQuiz = (kind === "QUIZ_PASSED" || kind === "QUIZ_FAILED") && res?.type !== "QUIZ";
  if (res && kind !== "STARTED" && !quizOnNonQuiz) {
    const st = (await prisma.resourceStats.findUnique({ where: { resourceId: res.id } })) ?? (await prisma.resourceStats.create({ data: { resourceId: res.id } }));
    const next = banditUpdate(st, kind, payload.selfRating);
    if (next.alpha !== st.alpha || next.beta !== st.beta) {
      await prisma.resourceStats.update({ where: { resourceId: res.id }, data: next });
      invalidateCatalog();
      const eff = (a: number, b: number) => Math.round((a / (a + b)) * 100);
      changes.push(`"${res.title}" effectiveness for all students: ${eff(st.alpha, st.beta)}% → ${eff(next.alpha, next.beta)}%.`);
    }
  }

  await prisma.learningPath.update({ where: { id: step.pathId }, data: { tuning: tuning as unknown as Prisma.InputJsonValue } });

  let version = step.path.version;
  if (kind !== "STARTED") {
    const r = await replan(step.pathId, `${kindLabel(kind)}: ${skill}`, changes);
    version = r.version;
    changes.splice(0, changes.length, ...r.changes);
  }

  const effects = await recordActivity(userId, { xp, minutes, qualifying });
  if (effects.freezeDates.length) changes.push(`A streak freeze covered ${effects.freezeDates.length} missed day${effects.freezeDates.length > 1 ? "s" : ""}.`);
  if (effects.freezeEarned) changes.push("You earned a streak freeze for a 7-day run.");
  const milestones = await evaluateMilestones(userId, { comeback: effects.comeback });
  return { changes, version, xp, milestones, comeback: effects.comeback, estimateNote: res ? `${fmtMin(res.hours * 60)} catalog estimate` : null };
}

const kindLabel = (k: AdaptEventKind) => ({ STARTED: "Started", COMPLETED: "Completed", SKIPPED: "Skipped", QUIZ_PASSED: "Quiz passed", QUIZ_FAILED: "Quiz not passed" })[k];

/** "I have this, add proof" -> APP evidence, recompute, 15 XP, qualifying activity. */
export async function addProof(userId: string, skillId: string, type: keyof typeof EVIDENCE_WEIGHTS, sourceText: string) {
  await prisma.evidence.create({ data: { userId, skillId, type, origin: "APP", weight: EVIDENCE_WEIGHTS[type], sourceText } });
  await recomputeUserSkills(userId);
  const effects = await recordActivity(userId, { xp: PROGRESS.xp.proofAdded, qualifying: true });
  const milestones = await evaluateMilestones(userId, { comeback: effects.comeback });
  // re-plan the active path so a proven skill drops out
  const path = await prisma.learningPath.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
  const replanned = path ? await replan(path.id, "Proof added", []) : null;
  return { xp: PROGRESS.xp.proofAdded, milestones: milestones.map((m) => m.title), changes: replanned?.changes ?? [] };
}
