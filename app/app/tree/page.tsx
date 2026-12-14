"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useApi } from "@/lib/useApi";
import { Card } from "@/components/ui/card";
import { Loading } from "@/components/Loading";
import { EvidenceDrawer, type EvidenceRow, type ResourceRow } from "@/components/EvidenceDrawer";
import type { TreeNodeData } from "@/components/SkillTree";

const SkillTree = dynamic(() => import("@/components/SkillTree").then((m) => m.SkillTree), { ssr: false, loading: () => <Loading /> });

type TreeResp = {
  role: { id: string; title: string };
  roles: { id: string; title: string; point: number }[];
  nodes: TreeNodeData[];
  edges: { id: string; source: string; target: string }[];
  evidence: EvidenceRow[];
  resources: ResourceRow[];
};

const LEGEND = [
  ["MASTERED", "bg-teal/40 border-teal"],
  ["IN_PROGRESS", "bg-surface border-teal/70"],
  ["AVAILABLE", "bg-amber/10 border-amber"],
  ["LOCKED", "bg-ink border-slate-700"],
  ["UNKNOWN", "bg-ink border-dashed border-slate-500"],
] as const;
const LABEL: Record<string, string> = { MASTERED: "Mastered", IN_PROGRESS: "In progress", AVAILABLE: "Ready to learn", LOCKED: "Locked", UNKNOWN: "Not shown yet" };

export default function TreePage() {
  const [roleId, setRoleId] = useState<string | null>(null);
  const { data, loading, error, reload } = useApi<TreeResp>(`/api/tree${roleId ? `?roleId=${encodeURIComponent(roleId)}` : ""}`);
  const [sel, setSel] = useState<string | null>(null);
  if (loading && !data) return <Loading />;
  if (error || !data) return <p className="text-coral-soft">{error}</p>;
  const node = data.nodes.find((n) => n.id === sel);
  const counts = data.nodes.reduce<Record<string, number>>((a, n) => ({ ...a, [n.state]: (a[n.state] ?? 0) + 1 }), {});
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Skill tree</h1>
          <p className="text-sm text-slate-400">Prerequisites flow top to bottom. Finish a node to unlock what depends on it.</p>
        </div>
        <select
          value={data.role.id}
          onChange={(e) => setRoleId(e.target.value)}
          className="h-10 rounded-md border border-input bg-surface px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {data.roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title} ({Math.round(r.point * 100)}%)
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-slate-300">
        {LEGEND.map(([s, cls]) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={`h-3 w-4 rounded border-2 ${cls}`} /> {LABEL[s]} <span className="num text-slate-500">{counts[s] ?? 0}</span>
          </span>
        ))}
      </div>
      <Card className="h-[70vh] overflow-hidden p-0">
        <SkillTree nodes={data.nodes} edges={data.edges} onSelect={setSel} />
      </Card>
      <EvidenceDrawer
        open={!!node}
        onOpenChange={(o) => !o && setSel(null)}
        skill={node ? { id: node.id, name: node.name, state: node.userState, status: node.userState, confidence: node.confidence, mastery: node.mastery, reqLevel: node.reqLevel } : null}
        evidence={data.evidence}
        resources={data.resources}
        onProofAdded={() => {
          setSel(null);
          reload();
        }}
      />
    </div>
  );
}
