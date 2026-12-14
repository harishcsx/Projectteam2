import { prisma } from "@/lib/db";
import { fail, ok, withAuth } from "@/lib/api";
import { getQuiz } from "@/lib/ai/quiz";

export const GET = withAuth<{ params: { skillId: string } }>(async (_req, { params }) => {
  const skill = await prisma.skill.findUnique({ where: { id: params.skillId } });
  if (!skill) return fail("Unknown skill", 404);
  return ok({ skill: skill.name, ...(await getQuiz(skill.name)) });
});
