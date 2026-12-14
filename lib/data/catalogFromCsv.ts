/** Build an engine Catalog straight from data/*.csv (ids = names). No DB needed. */
import { FIT } from "@/lib/config/weights";
import { buildCatalog, type Catalog } from "@/lib/engine/types";
import { loadAliases, loadResources, loadRoles, loadSkills } from "./csv";

export function catalogFromCsv(): Catalog {
  const roles = loadRoles();
  return buildCatalog({
    skills: loadSkills().map((s) => ({ id: s.name, name: s.name, category: s.category, prereqs: s.prerequisites })),
    aliases: loadAliases().map((a) => ({ alias: a.alias, skillId: a.skill })),
    roles: roles.map((r) => ({
      id: r.title,
      title: r.title,
      domain: r.domain,
      riasec: r.riasec,
      description: r.description,
      skills: [
        ...r.required.map((x) => ({ skillId: x.skill, kind: "REQUIRED" as const, level: x.level, importance: FIT.requiredImportance })),
        ...r.preferred.map((x) => ({ skillId: x.skill, kind: "PREFERRED" as const, level: x.level, importance: FIT.preferredImportance })),
      ],
    })),
    resources: loadResources().map((r, i) => ({ id: `R${i}`, ...r, skillId: r.skill, alpha: 1, beta: 1 })),
  });
}
