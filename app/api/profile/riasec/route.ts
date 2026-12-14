import { z } from "zod";
import { prisma } from "@/lib/db";
import { ok, parseBody, withAuth } from "@/lib/api";

const Body = z.object({ code: z.string().regex(/^[RIASEC]{1,3}$/), weeklyGoalMinutes: z.number().int().min(30).max(2400).optional() });

export const POST = withAuth(async (req, { user }) => {
  const b = await parseBody(req, Body);
  await prisma.studentProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, riasec: b.code }, update: { riasec: b.code } });
  if (b.weeklyGoalMinutes)
    await prisma.streak.upsert({ where: { userId: user.id }, create: { userId: user.id, weeklyGoalMinutes: b.weeklyGoalMinutes }, update: { weeklyGoalMinutes: b.weeklyGoalMinutes } });
  return ok({ riasec: b.code });
});
