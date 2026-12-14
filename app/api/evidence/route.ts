import { z } from "zod";
import { prisma } from "@/lib/db";
import { fail, ok, parseBody, withAuth } from "@/lib/api";
import { addProof } from "@/lib/services/adaptService";

const Body = z.object({
  skillId: z.string(),
  type: z.enum(["PROJECT_OUTCOME", "CERTIFICATION", "COURSE_COMPLETED", "INTERNSHIP", "SELF_CLAIM"]),
  sourceText: z.string().trim().min(3).max(400),
});

export const POST = withAuth(async (req, { user }) => {
  const b = await parseBody(req, Body);
  if (!(await prisma.skill.findUnique({ where: { id: b.skillId } }))) return fail("Unknown skill", 404);
  return ok(await addProof(user.id, b.skillId, b.type, b.sourceText), { status: 201 });
});
