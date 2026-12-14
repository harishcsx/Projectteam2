import { z } from "zod";
import { ok, parseBody, withAuth } from "@/lib/api";
import { getCatalog } from "@/lib/services/catalog";
import { loadProfileView } from "@/lib/services/profileService";
import { rankRoles } from "@/lib/engine/match";
import { generatePath, getActivePath } from "@/lib/services/pathService";

export const GET = withAuth(async (_req, { user }) => ok(await getActivePath(user.id)));

const Body = z.object({ roleId: z.string().optional() });

export const POST = withAuth(async (req, { user }) => {
  const { roleId } = await parseBody(req, Body);
  const rid = roleId ?? rankRoles(await getCatalog(), await loadProfileView(user.id))[0].roleId;
  await generatePath(user.id, rid);
  return ok(await getActivePath(user.id), { status: 201 });
});
