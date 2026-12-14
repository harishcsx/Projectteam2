import { z } from "zod";
import { prisma } from "@/lib/db";
import { ok, parseBody, withAuth } from "@/lib/api";

const Body = z.object({ weeklyGoalMinutes: z.number().int().min(30).max(2400) });

export const PATCH = withAuth(async (req, { user }) => {
  const { weeklyGoalMinutes } = await parseBody(req, Body);
  await prisma.streak.upsert({ where: { userId: user.id }, create: { userId: user.id, weeklyGoalMinutes }, update: { weeklyGoalMinutes } });
  return ok({ weeklyGoalMinutes });
});
