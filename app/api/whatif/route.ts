import { z } from "zod";
import { ok, parseBody, withAuth } from "@/lib/api";
import { whatIf } from "@/lib/engine/whatif";
import { getCatalog } from "@/lib/services/catalog";
import { loadProfileView } from "@/lib/services/profileService";

const Body = z.object({ resourceIds: z.array(z.string()).max(30), roleIds: z.array(z.string()).max(12).optional() });

export const POST = withAuth(async (req, { user }) => {
  const b = await parseBody(req, Body);
  const [catalog, profile] = await Promise.all([getCatalog(), loadProfileView(user.id)]);
  return ok(whatIf(catalog, profile, b.resourceIds, b.roleIds));
});
