"use client";
import { useMemo } from "react";
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { CheckCircle2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export type TreeNodeData = { id: string; name: string; category: string; state: string; mastery: number; confidence: number; userState: string; inRole: boolean; kind?: string; reqLevel?: number; x: number; y: number };

const STYLE: Record<string, string> = {
  MASTERED: "border-teal bg-teal/25 text-white shadow-lg shadow-teal/20",
  IN_PROGRESS: "border-teal/70 bg-surface text-slate-100",
  AVAILABLE: "border-amber bg-amber/10 text-amber-soft shadow-md shadow-amber/10",
  LOCKED: "border-slate-700 bg-ink/80 text-slate-500",
  UNKNOWN: "border-dashed border-slate-500 bg-ink/60 text-slate-300",
};
export const STATE_LABEL: Record<string, string> = { MASTERED: "Mastered", IN_PROGRESS: "In progress", AVAILABLE: "Ready to learn", LOCKED: "Locked", UNKNOWN: "Not shown yet" };

function SkillNode({ data }: NodeProps<Node<TreeNodeData>>) {
  return (
    <div className={cn("w-[190px] cursor-pointer rounded-xl border-2 px-3 py-2 transition-transform hover:scale-[1.03]", STYLE[data.state])}>
      <Handle type="target" position={Position.Top} className="!h-1.5 !w-1.5 !border-0 !bg-slate-500" />
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-[13px] font-semibold">{data.name}</span>
        {data.state === "MASTERED" && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-soft" />}
        {data.state === "LOCKED" && <Lock className="h-3.5 w-3.5 shrink-0" />}
      </div>
      <div className="mt-0.5 flex items-center justify-between text-[10px] opacity-80">
        <span>{STATE_LABEL[data.state]}</span>
        {data.inRole ? <span>{data.kind === "REQUIRED" ? "req" : "pref"} L{data.reqLevel}</span> : <span>prereq</span>}
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-teal" style={{ width: `${Math.round(data.mastery * 100)}%` }} />
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-1.5 !w-1.5 !border-0 !bg-slate-500" />
    </div>
  );
}
const nodeTypes = { skill: SkillNode };

export function SkillTree({ nodes, edges, onSelect }: { nodes: TreeNodeData[]; edges: { id: string; source: string; target: string }[]; onSelect: (id: string) => void }) {
  const state = useMemo(() => new Map(nodes.map((n) => [n.id, n.state])), [nodes]);
  const rfNodes: Node<TreeNodeData>[] = useMemo(() => nodes.map((n) => ({ id: n.id, type: "skill", position: { x: n.x, y: n.y }, data: n, draggable: true })), [nodes]);
  const rfEdges: Edge[] = useMemo(
    () =>
      edges.map((e) => {
        const done = state.get(e.source) === "MASTERED" || state.get(e.source) === "IN_PROGRESS";
        return {
          ...e,
          animated: state.get(e.target) === "AVAILABLE",
          style: { stroke: done ? "#14B8A6" : "#475569", strokeWidth: done ? 2 : 1.5, strokeDasharray: state.get(e.target) === "UNKNOWN" ? "5 4" : undefined },
          markerEnd: { type: MarkerType.ArrowClosed, color: done ? "#14B8A6" : "#475569" },
        };
      }),
    [edges, state],
  );
  return (
    <ReactFlow nodes={rfNodes} edges={rfEdges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.15 }} minZoom={0.3} onNodeClick={(_, n) => onSelect(n.id)} proOptions={{ hideAttribution: true }} style={{ background: "#0F172A" }}>
      <Background color="#1E293B" gap={22} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
