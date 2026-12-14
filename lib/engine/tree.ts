/**
 * Skill tree: DAG of the role's skills plus all their ancestors (from SkillPrerequisite).
 * Node states: MASTERED, IN_PROGRESS, AVAILABLE, LOCKED, UNKNOWN (dashed).
 */
import dagre from "dagre";
import { TREE } from "@/lib/config/weights";
import { getSkill } from "./evidence";
import type { Catalog, ProfileView } from "./types";

export type NodeState = "MASTERED" | "IN_PROGRESS" | "AVAILABLE" | "LOCKED" | "UNKNOWN";

export interface TreeNode {
  id: string;
  name: string;
  category: string;
  state: NodeState;
  mastery: number;
  confidence: number;
  userState: string;
  inRole: boolean;
  kind?: "REQUIRED" | "PREFERRED";
  reqLevel?: number;
  x: number;
  y: number;
}
export interface TreeEdge {
  id: string;
  source: string;
  target: string;
}

export function ancestorsOf(skillIds: string[], catalog: Catalog): Set<string> {
  const out = new Set<string>();
  const stack = [...skillIds];
  while (stack.length) {
    const id = stack.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    for (const p of catalog.skillById.get(id)?.prereqs ?? []) stack.push(p);
  }
  return out;
}

/** Prereq is satisfied when mastered or evidenced. */
export function isSatisfied(skillId: string, profile: ProfileView): boolean {
  const us = getSkill(profile.skills, skillId);
  return us.mastery >= TREE.masteredAt || us.state === "EVIDENCED";
}

/** Topological order (Kahn) restricted to `ids`. Stable by name for determinism. */
export function topoOrder(ids: Set<string>, catalog: Catalog): string[] {
  const indeg = new Map<string, number>();
  ids.forEach((id) => indeg.set(id, (catalog.skillById.get(id)?.prereqs ?? []).filter((p) => ids.has(p)).length));
  const name = (id: string) => catalog.skillById.get(id)?.name ?? id;
  const queue = [...ids].filter((id) => indeg.get(id) === 0).sort((a, b) => name(a).localeCompare(name(b)));
  const out: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    out.push(id);
    for (const d of catalog.dependents.get(id) ?? []) {
      if (!ids.has(d)) continue;
      indeg.set(d, indeg.get(d)! - 1);
      if (indeg.get(d) === 0) {
        queue.push(d);
        queue.sort((a, b) => name(a).localeCompare(name(b)));
      }
    }
  }
  return out;
}

export function nodeState(skillId: string, profile: ProfileView, opts: { inProgress: Set<string>; pathSkills: Set<string> }, catalog: Catalog): NodeState {
  const us = getSkill(profile.skills, skillId);
  if (us.mastery >= TREE.masteredAt) return "MASTERED";
  if (opts.inProgress.has(skillId) || us.state === "EVIDENCED" || us.state === "INFERRED") return "IN_PROGRESS";
  const prereqs = catalog.skillById.get(skillId)?.prereqs ?? [];
  if (!prereqs.every((p) => isSatisfied(p, profile))) return "LOCKED";
  if (us.state === "STATED_ABSENT" || opts.pathSkills.has(skillId)) return "AVAILABLE";
  return "UNKNOWN";
}

export function buildTree(
  roleSkills: { skillId: string; kind: "REQUIRED" | "PREFERRED"; level: number }[],
  catalog: Catalog,
  profile: ProfileView,
  opts: { inProgress?: Set<string>; pathSkills?: Set<string> } = {},
): { nodes: TreeNode[]; edges: TreeEdge[] } {
  const o = { inProgress: opts.inProgress ?? new Set<string>(), pathSkills: opts.pathSkills ?? new Set<string>() };
  const roleMap = new Map(roleSkills.map((r) => [r.skillId, r]));
  const ids = ancestorsOf([...roleMap.keys()], catalog);
  const edges: TreeEdge[] = [];
  ids.forEach((id) => {
    for (const p of catalog.skillById.get(id)?.prereqs ?? []) if (ids.has(p)) edges.push({ id: `${p}->${id}`, source: p, target: id });
  });
  const pos = layout([...ids], edges);
  const nodes: TreeNode[] = topoOrder(ids, catalog).map((id) => {
    const s = catalog.skillById.get(id)!;
    const us = getSkill(profile.skills, id);
    const rs = roleMap.get(id);
    return {
      id,
      name: s.name,
      category: s.category,
      state: nodeState(id, profile, o, catalog),
      mastery: us.mastery,
      confidence: us.confidence,
      userState: us.state,
      inRole: !!rs,
      kind: rs?.kind,
      reqLevel: rs?.level,
      x: pos.get(id)?.x ?? 0,
      y: pos.get(id)?.y ?? 0,
    };
  });
  return { nodes, edges };
}

export const NODE_W = 190;
export const NODE_H = 64;

/** dagre top-to-bottom layout; returns top-left positions for React Flow. */
export function layout(ids: string[], edges: TreeEdge[]): Map<string, { x: number; y: number }> {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "TB", nodesep: 30, ranksep: 70, marginx: 20, marginy: 20 });
  g.setDefaultEdgeLabel(() => ({}));
  ids.forEach((id) => g.setNode(id, { width: NODE_W, height: NODE_H }));
  edges.forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);
  const m = new Map<string, { x: number; y: number }>();
  ids.forEach((id) => {
    const n = g.node(id);
    m.set(id, { x: n.x - NODE_W / 2, y: n.y - NODE_H / 2 });
  });
  return m;
}

/** Skills whose entire ancestor branch (≥1 prereq) is mastered. */
export function completedBranches(profile: ProfileView, catalog: Catalog): string[] {
  return catalog.skills
    .filter((s) => s.prereqs.length > 0)
    .filter((s) => [...ancestorsOf([s.id], catalog)].every((id) => getSkill(profile.skills, id).mastery >= TREE.masteredAt))
    .map((s) => s.id);
}
