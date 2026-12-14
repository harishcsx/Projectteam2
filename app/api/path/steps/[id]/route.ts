import { z } from "zod";
import { prisma } from "@/lib/db";
import { fail, ok, parseBody, withAuth } from "@/lib/api";
import { evaluateMilestones } from "@/lib/services/progressService";

const Body = z.object({ ifThenPlan: z.string().trim().max(300) });

/** Save an implementation intention: "If it is ___, then I will ___". */
export const PATCH = withAuth<{ params: { id: string } }>(async (req, { user, params }) => {
  const { ifThenPlan } = await parseBody(req, Body);
  const step = await prisma.pathStep.findUnique({ where: { id: params.id }, include: { path: true } });
  if (!step || step.path.userId !== user.id) return fail("Step not found", 404);
  await prisma.pathStep.update({ where: { id: params.id }, data: { ifThenPlan: ifThenPlan || null } });
  const milestones = await evaluateMilestones(user.id);
  return ok({ ifThenPlan, milestones: milestones.map((m) => m.title) });
});
