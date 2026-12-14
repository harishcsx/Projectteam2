import { ok, withAuth } from "@/lib/api";
import { getProgress } from "@/lib/services/progressService";

export const GET = withAuth(async (_req, { user }) => ok(await getProgress(user.id)));
