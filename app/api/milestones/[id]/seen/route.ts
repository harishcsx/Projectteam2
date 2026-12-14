import { prisma } from "@/lib/db";
import { ok, withAuth } from "@/lib/api";

export const POST = withAuth<{ params: { id: string } }>(async (_req, { user, params }) => {
  await prisma.userMilestone.updateMany({ where: { userId: user.id, milestoneId: params.id }, data: { seen: true } });
  return ok({ seen: true });
});
