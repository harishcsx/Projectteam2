import { ok, withAuth } from "@/lib/api";
import { getMatchOverview } from "@/lib/services/matchService";

export const GET = withAuth(async (_req, { user }) => ok(await getMatchOverview(user.id)));
