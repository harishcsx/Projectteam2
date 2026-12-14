import { z } from "zod";
import { ok, parseBody, withAuth } from "@/lib/api";
import { handleStepEvent } from "@/lib/services/adaptService";

const Body = z.object({
  kind: z.enum(["STARTED", "COMPLETED", "SKIPPED", "QUIZ_PASSED", "QUIZ_FAILED"]),
  actualMinutes: z.number().int().min(1).max(100000).optional(),
  selfRating: z.number().int().min(1).max(5).optional(),
  minutes: z.number().int().min(0).max(1440).optional(),
  score: z.number().int().min(0).max(5).optional(),
});

export const POST = withAuth<{ params: { id: string } }>(async (req, { user, params }) => {
  const { kind, ...payload } = await parseBody(req, Body);
  return ok(await handleStepEvent(user.id, params.id, kind, payload));
});
