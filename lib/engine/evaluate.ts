/** Pure: full evaluation of one analysed profile (used by batch eval and admin batch page). */
import { computeGaps } from "./gaps";
import { rankRoles } from "./match";
import { planPath } from "./path";
import { buildTree } from "./tree";
import type { Catalog, ProfileView } from "./types";

export function evaluateProfile(catalog: Catalog, profile: ProfileView) {
  const ranked = rankRoles(catalog, profile);
  const top = ranked[0];
  const gaps = computeGaps(top, ranked.slice(0, 5), catalog);
  const role = catalog.roles.find((r) => r.id === top.roleId)!;
  const path = planPath({ gaps, catalog, profile });
  const tree = buildTree(role.skills, catalog, profile, { pathSkills: new Set(path.map((p) => p.skillId)) });
  const second = ranked[1];
  const ambiguous = !!second && second.fit.point >= top.fit.low && top.fit.high - top.fit.low > 0.3 && top.fit.point - second.fit.point < 0.03;
  return { ranked, top, gaps, path, tree, ambiguous };
}
