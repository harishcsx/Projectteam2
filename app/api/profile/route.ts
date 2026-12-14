import { z } from "zod";
import { prisma } from "@/lib/db";
import { ok, parseBody, withAuth } from "@/lib/api";
import { ProfileFormSchema } from "@/lib/ai/schema";
import { analyzeAndSave } from "@/lib/services/profileService";
import { getMatchOverview } from "@/lib/services/matchService";
import { evaluateMilestones } from "@/lib/services/progressService";

const Body = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("text"), text: z.string().trim().min(1).max(12000), resumeUrl: z.string().url().optional(), avatarUrl: z.string().url().optional() }),
  z.object({ mode: z.literal("form"), form: ProfileFormSchema, resumeUrl: z.string().url().optional(), avatarUrl: z.string().url().optional() }),
]);

export const GET = withAuth(async (_req, { user }) => {
  const profile = await prisma.studentProfile.findUnique({ where: { userId: user.id } });
  return ok(profile);
});

export const POST = withAuth(async (req, { user }) => {
  const b = await parseBody(req, Body);
  const result = await analyzeAndSave(user.id, b.mode === "text" ? { text: b.text } : { form: b.form });
  if (b.resumeUrl) await prisma.studentProfile.update({ where: { userId: user.id }, data: { resumeUrl: b.resumeUrl } });
  if (b.avatarUrl) await prisma.user.update({ where: { id: user.id }, data: { avatarUrl: b.avatarUrl } });
  await evaluateMilestones(user.id);
  const overview = await getMatchOverview(user.id);
  return ok({ source: result.source, flags: result.flags, skillsFound: result.skillsFound, completeness: result.profile.completeness, overview });
});
