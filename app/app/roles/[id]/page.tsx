"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Loader2, Target } from "lucide-react";
import { api } from "@/lib/client";
import { useApi } from "@/lib/useApi";
import type { Range } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FitRing, RangeBar } from "@/components/FitRing";
import { StateBadge } from "@/components/StateBadge";
import { EvidenceDrawer, type EvidenceRow, type ResourceRow } from "@/components/EvidenceDrawer";
import { Loading } from "@/components/Loading";
import { toast } from "@/components/Toaster";

type Breakdown = { skillId: string; name: string; kind: string; reqLevel: number; importance: number; state: string; userLevel: number; confidence: number; mastery: number; coverage: Range; status: string; bridgeFrom?: { name: string } };
type Gap = { skillId: string; name: string; state: string; reason: string; priority: number; hours: number; rolesSharingGap: number };
type Detail = {
  role: { id: string; title: string; domain: string; description: string | null; riasec: string };
  rank: number;
  fit: { fit: Range; required: Range; preferred: Range; interest: Range; evidenceStrength: number };
  breakdown: Breakdown[];
  gaps: Record<"STATED_ABSENT" | "BELOW_LEVEL" | "BRIDGEABLE" | "NOT_SHOWN_YET", Gap[]>;
  evidence: EvidenceRow[];
  resources: ResourceRow[];
};

const GROUPS = [
  { key: "BELOW_LEVEL", title: "Level up", hint: "You've shown it, the role wants more depth or proof." },
  { key: "BRIDGEABLE", title: "Bridgeable", hint: "A related skill gives you a head start." },
  { key: "NOT_SHOWN_YET", title: "Not shown yet", hint: "Missing information is not a missing skill." },
  { key: "STATED_ABSENT", title: "You said not yet", hint: "The only true gaps: you told us." },
] as const;

export default function RolePage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const { data, loading, error, reload } = useApi<Detail>(`/api/roles/${params.id}/gaps`);
  const [sel, setSel] = useState<Breakdown | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <Loading />;
  if (error || !data) return <p className="text-coral-soft">{error}</p>;
  const { fit } = data;
  const strength: Range = { low: fit.evidenceStrength, point: fit.evidenceStrength, high: fit.evidenceStrength };
  const open = (skillId: string) => setSel(data.breakdown.find((b) => b.skillId === skillId) ?? null);

  async function target() {
    setBusy(true);
    try {
      await api("/api/path", { json: { roleId: data!.role.id } });
      toast(`New path toward ${data!.role.title}`, ["Your learning path and skill tree now target this role."]);
      router.push("/app/path");
    } catch (e) {
      toast("Could not create path", [(e as Error).message]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/app" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200"><ArrowLeft className="h-4 w-4" /> Cockpit</Link>
      <Card>
        <CardContent className="flex flex-col gap-8 pt-6 md:flex-row md:items-center">
          <FitRing fit={fit.fit} size={190} />
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="muted">#{data.rank} of 12</Badge>
              <Badge variant="muted">{data.role.domain}</Badge>
              <Badge variant="muted">RIASEC {data.role.riasec}</Badge>
            </div>
            <h1 className="mt-2 text-3xl font-bold">{data.role.title}</h1>
            <p className="mt-1 text-slate-400">{data.role.description}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <RangeBar label="Required (65%)" value={fit.required} />
              <RangeBar label="Preferred (20%)" value={fit.preferred} />
              <RangeBar label="Evidence strength" value={strength} hint="How strong the proof behind your skills is." />
              <RangeBar label="Interest fit (15%)" value={fit.interest} hint="Never overrides skills." />
            </div>
            <Button className="mt-5" onClick={target} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Target className="h-4 w-4" />} Make this my target role
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Skill by skill</CardTitle>
          <CardDescription>Click any skill to see the evidence behind it.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {data.breakdown
            .slice()
            .sort((a, b) => (a.kind === b.kind ? b.coverage.point - a.coverage.point : a.kind === "REQUIRED" ? -1 : 1))
            .map((b) => (
              <button key={b.skillId} onClick={() => setSel(b)} className="rounded-xl border border-white/5 bg-ink/30 p-3 text-left transition-colors hover:border-teal/40">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">
                    {b.name} <span className="text-xs text-slate-500">· {b.kind.toLowerCase()} L{b.reqLevel}</span>
                  </span>
                  <StateBadge state={b.status} />
                </div>
                <RangeBar value={b.coverage} />
                {b.bridgeFrom && <p className="mt-1 text-xs text-amber-soft">Bridge from {b.bridgeFrom.name}</p>}
              </button>
            ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {GROUPS.map((g) => (
          <Card key={g.key}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between">{g.title} <span className="num text-sm text-slate-500">{data.gaps[g.key].length}</span></CardTitle>
              <CardDescription>{g.hint}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.gaps[g.key].length === 0 && <p className="text-xs text-slate-500">None</p>}
              {data.gaps[g.key].map((x) => (
                <button key={x.skillId} onClick={() => open(x.skillId)} className="w-full rounded-lg border border-white/5 p-2.5 text-left text-sm hover:border-teal/40">
                  <div className="flex items-center justify-between">
                    <span>{x.name}</span>
                    <span className="num text-[11px] text-slate-500">prio {x.priority.toFixed(2)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">{x.reason}</p>
                </button>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <EvidenceDrawer
        open={!!sel}
        onOpenChange={(o) => !o && setSel(null)}
        skill={sel ? { id: sel.skillId, name: sel.name, state: sel.state, status: sel.status, confidence: sel.confidence, mastery: sel.mastery, level: sel.userLevel, reqLevel: sel.reqLevel } : null}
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
