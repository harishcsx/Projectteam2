"use client";
import { ExternalLink, FileText } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { EVIDENCE_LABEL, StateBadge } from "./StateBadge";
import { AddProofButton } from "./AddProof";

export type EvidenceRow = { id: string; skillId: string; type: string; sourceText: string; weight: number };
export type ResourceRow = { id: string; title: string; provider: string; skillId: string; level: number; type: string; hours: number; cost: string; url: string | null };

export function EvidenceDrawer({
  open,
  onOpenChange,
  skill,
  evidence,
  resources = [],
  onProofAdded,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  skill: { id: string; name: string; state?: string; confidence?: number; mastery?: number; level?: number; reqLevel?: number; status?: string } | null;
  evidence: EvidenceRow[];
  resources?: ResourceRow[];
  onProofAdded?: () => void;
}) {
  if (!skill) return null;
  const ev = evidence.filter((e) => e.skillId === skill.id);
  const res = resources.filter((r) => r.skillId === skill.id);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{skill.name}</SheetTitle>
          <SheetDescription>Why we think what we think, and how to prove more.</SheetDescription>
          <div className="flex flex-wrap gap-2 pt-1">
            {skill.status && <StateBadge state={skill.status} />}
            {skill.state && skill.status !== skill.state && <StateBadge state={skill.state} />}
            {skill.reqLevel ? <Badge variant="muted">Role needs level {skill.reqLevel}</Badge> : null}
            {skill.level ? <Badge variant="muted">Shown at level {skill.level}</Badge> : null}
          </div>
        </SheetHeader>
        {skill.confidence !== undefined && (
          <div className="mb-5 grid grid-cols-2 gap-4 rounded-xl bg-ink/50 p-4">
            <div>
              <p className="text-xs text-slate-400">Confidence (noisy-OR)</p>
              <p className="num text-xl">{Math.round((skill.confidence ?? 0) * 100)}%</p>
              <Progress value={(skill.confidence ?? 0) * 100} className="mt-1" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Mastery</p>
              <p className="num text-xl">{Math.round((skill.mastery ?? 0) * 100)}%</p>
              <Progress value={(skill.mastery ?? 0) * 100} className="mt-1" indicatorClassName="bg-amber" />
            </div>
          </div>
        )}
        <h4 className="mb-2 text-sm font-semibold">Evidence ({ev.length})</h4>
        {ev.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-600 p-4 text-sm text-slate-400">
            Nothing on record yet. That is <span className="text-slate-200">not</span> proof you lack it, we just haven&apos;t seen it.
          </div>
        ) : (
          <ul className="space-y-2">
            {ev.map((e) => (
              <li key={e.id} className="rounded-xl border border-white/5 bg-ink/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className={e.type === "NEGATION" ? "text-xs font-medium text-coral-soft" : "text-xs font-medium text-teal-soft"}>{EVIDENCE_LABEL[e.type] ?? e.type}</span>
                  <span className="num text-xs text-slate-400">weight {e.weight.toFixed(2)}</span>
                </div>
                <p className="mt-1 flex gap-2 text-sm text-slate-300">
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <span>“{e.sourceText}”</span>
                </p>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <AddProofButton skillId={skill.id} skillName={skill.name} onAdded={onProofAdded} />
        </div>
        {res.length > 0 && (
          <>
            <h4 className="mb-2 mt-6 text-sm font-semibold">Resources</h4>
            <ul className="space-y-2">
              {res.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 rounded-xl border border-white/5 p-3 text-sm">
                  <div>
                    <p className="font-medium">{r.title}</p>
                    <p className="text-xs text-slate-400">
                      {r.provider} · {r.type.toLowerCase()} · L{r.level} · {r.hours}h · {r.cost}
                    </p>
                  </div>
                  {r.url ? (
                    <a href={r.url} target="_blank" rel="noreferrer" className="shrink-0 text-teal hover:text-teal-soft" aria-label="Open resource">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  ) : (
                    <Badge variant="muted">in-app</Badge>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
