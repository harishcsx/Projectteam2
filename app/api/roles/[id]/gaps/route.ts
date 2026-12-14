import { ok, withAuth } from "@/lib/api";
import { getRoleDetail } from "@/lib/services/matchService";

export const GET = withAuth<{ params: { id: string } }>(async (_req, { user, params }) => ok(await getRoleDetail(user.id, params.id)));
