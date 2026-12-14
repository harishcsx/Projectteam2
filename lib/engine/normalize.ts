/**
 * Skill normalisation: exact name -> alias -> fuzzy (Levenshtein) -> unmapped.
 * Pure: depends only on the catalog passed in.
 */
import { distance } from "fastest-levenshtein";
import { NORMALIZE } from "@/lib/config/weights";
import type { Catalog } from "./types";

export type NormalizeResult =
  | { status: "mapped"; skillId: string; method: "exact" | "alias" | "fuzzy"; raw: string; distance?: number }
  | { status: "ambiguous"; raw: string; candidates: string[] }
  | { status: "unmapped"; raw: string };

export const cleanToken = (raw: string) =>
  raw
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/^[\s"'(\[]+|[\s"'.,;:)\]!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** All searchable terms: canonical names + aliases, lowercase -> skill id. */
export function termIndex(catalog: Catalog): Map<string, string> {
  const m = new Map<string, string>();
  for (const s of catalog.skills) m.set(s.name.toLowerCase(), s.id);
  catalog.aliases.forEach((id, a) => m.set(a, id));
  return m;
}

export function normalizeSkill(raw: string, catalog: Catalog): NormalizeResult {
  const direct = raw.trim().toLowerCase();
  const directHit = catalog.skillByName.get(direct);
  if (directHit) return { status: "mapped", skillId: directHit.id, method: "exact", raw };
  const t = cleanToken(raw);
  if (!t) return { status: "unmapped", raw };
  const byName = catalog.skillByName.get(t);
  if (byName) return { status: "mapped", skillId: byName.id, method: "exact", raw };
  const alias = catalog.aliases.get(t);
  if (alias) return { status: "mapped", skillId: alias, method: "alias", raw };
  // tolerate trailing plural / ".js" spacing differences
  const loose = t.replace(/s$/, "");
  const looseHit = catalog.skillByName.get(loose)?.id ?? catalog.aliases.get(loose);
  if (looseHit) return { status: "mapped", skillId: looseHit, method: "alias", raw };

  if (t.length < NORMALIZE.fuzzyMinLength) return { status: "unmapped", raw };
  const maxD = Math.max(1, Math.floor(t.length * NORMALIZE.fuzzyMaxDistanceRatio));
  let best = Infinity;
  let hits = new Set<string>();
  termIndex(catalog).forEach((id, term) => {
    if (term.length < NORMALIZE.fuzzyMinLength) return;
    const d = distance(t, term);
    if (d < best) {
      best = d;
      hits = new Set([id]);
    } else if (d === best) hits.add(id);
  });
  if (best > maxD) return { status: "unmapped", raw };
  if (hits.size > 1) return { status: "ambiguous", raw, candidates: [...hits] };
  return { status: "mapped", skillId: [...hits][0], method: "fuzzy", raw, distance: best };
}
