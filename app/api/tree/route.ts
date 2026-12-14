import { ok, withAuth } from "@/lib/api";
import { getTree } from "@/lib/services/treeService";

export const GET = withAuth(async (req, { user }) => {
  const roleId = new URL(req.url).searchParams.get("roleId");
  return ok(await getTree(user.id, roleId));
});
