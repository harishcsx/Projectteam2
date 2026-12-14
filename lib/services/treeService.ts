import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/api";
import { rankRoles } from "@/lib/engine/match";
import { buildTree } from "@/lib/engine/tree";
import { getCatalog } from "./catalog";
import { loadProfileView } from "./profileService";

export async function getTree(userId: string, roleId?: string | null) {
  const [catalog, profile, path] = await Promise.all([
    getCatalog(),
    loadProfileView(userId),
    prisma.learningPath.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, include: { steps: true } }),
  ]);
  const ranked = rankRoles(catalog, profile);
  const rid = roleId ?? path?.roleId ?? ranked[0].roleId;
  const role = catalog.roles.find((r) => r.id === rid);
  if (!role) throw new HttpError(404, "Role not found");
  const steps = path?.roleId === rid ? path.steps : [];
  const tree = buildTree(role.skills, catalog, profile, {
    inProgress: new Set(steps.filter((s) => s.status === "IN_PROGRESS").map((s) => s.skillId)),
    pathSkills: new Set(steps.filter((s) => s.status === "AVAILABLE" || s.status === "LOCKED").map((s) => s.skillId)),
  });
  const ids = tree.nodes.map((n) => n.id);
  const evidence = await prisma.evidence.findMany({ where: { userId, skillId: { in: ids } }, orderBy: { weight: "desc" } });
  return {
    role: { id: role.id, title: role.title },
    roles: ranked.map((r) => ({ id: r.roleId, title: r.title, point: r.fit.point })),
    ...tree,
    evidence: evidence.map((e) => ({ id: e.id, skillId: e.skillId, type: e.type, sourceText: e.sourceText.replace(/^\[L\d\]\s*/, ""), weight: e.weight })),
    resources: catalog.resources.filter((r) => ids.includes(r.skillId)),
  };
}
