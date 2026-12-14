import { z } from "zod";
import { prisma } from "@/lib/db";
import { ok, parseBody, withAuth } from "@/lib/api";
import { EVIDENCE_WEIGHTS } from "@/lib/config/weights";
import { pickClarifyQuestions } from "@/lib/engine/clarify";
import { getCatalog } from "@/lib/services/catalog";
import { loadProfileView, recomputeUserSkills } from "@/lib/services/profileService";
import { evaluateMilestones } from "@/lib/services/progressService";

export const GET = withAuth(async (_req, { user }) => {
  const [catalog, profile] = await Promise.all([getCatalog(), loadProfileView(user.id)]);
  return ok(pickClarifyQuestions(catalog, profile));
});

const Body = z.object({ answers: z.array(z.object({ skillId: z.string(), answer: z.enum(["yes", "some", "no"]) })).max(10) });

export const POST = withAuth(async (req, { user }) => {
  const { answers } = await parseBody(req, Body);
  const catalog = await getCatalog();
  const valid = answers.filter((a) => catalog.skillById.has(a.skillId));
  await prisma.evidence.deleteMany({ where: { userId: user.id, origin: "APP", sourceText: { startsWith: "Clarify:" }, skillId: { in: valid.map((a) => a.skillId) } } });
  await prisma.evidence.createMany({
    data: valid.map((a) => {
      const name = catalog.skillById.get(a.skillId)!.name;
      if (a.answer === "yes") return { userId: user.id, skillId: a.skillId, type: "SELF_CLAIM", weight: EVIDENCE_WEIGHTS.SELF_CLAIM, origin: "APP", sourceText: `Clarify: "Yes, I have used ${name}"` };
      if (a.answer === "some") return { userId: user.id, skillId: a.skillId, type: "CLARIFY_SOME", weight: EVIDENCE_WEIGHTS.CLARIFY_SOME, origin: "APP", sourceText: `Clarify: "I have used some ${name}"` };
      return { userId: user.id, skillId: a.skillId, type: "NEGATION", weight: 0, origin: "APP", sourceText: `Clarify: "I haven't used ${name} yet"` };
    }),
  });
  await recomputeUserSkills(user.id);
  await evaluateMilestones(user.id);
  return ok({ saved: valid.length });
});
