"use client";
import { useState } from "react";
import { AlertTriangle, Loader2, Play } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "@/lib/client";
import type { Range } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Batch = {
  ranAt: string;
  ms: number;
  rows: { id: string; externalId: string; name: string; topRole: string; second?: string; fit: Range; completeness: number; pathSteps: number; gaps: number; flags: string[]; error: string | null }[];
  malformed: { file: string; line: number; id?: string; reason: string }[];
  summary: { students: number; errors: number; flagged: number; avgFit: number; avgCompleteness: number; roleDistribution: { role: string; students: number }[]; completeness: { range: string; students: number }[] };
};

const flagVariant = (f: string) => (f.startsWith("unmapped") || f.startsWith("ambiguous") || f === "engine-error" ? "amber" : f.startsWith("conflict") ? "coral" : "muted");

export default function BatchPage() {
  const [data, setData] = useState<Batch | null>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      setData(await api<Batch>("/api/admin/batch", { json: {} }));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Batch evaluation</h1>
          <p className="text-sm text-slate-400">Runs the deterministic engine over every student and flags data quality issues.</p>
        </div>
        <Button size="lg" onClick={run} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Run engine on all students</Button>
      </div>

      {!data && !busy && <Card className="grid h-48 place-items-center text-slate-400">Press run to evaluate the cohort.</Card>}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="Students" value={String(data.summary.students)} />
            <Stat label="Engine errors" value={String(data.summary.errors)} />
            <Stat label="Flagged" value={String(data.summary.flagged)} />
            <Stat label="Avg top-role fit" value={`${Math.round(data.summary.avgFit * 100)}%`} />
            <Stat label="Runtime" value={`${data.ms} ms`} />
          </div>

          {data.malformed.length > 0 && (
            <Card className="border-amber/30">
              <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-amber-soft"><AlertTriangle className="h-4 w-4" /> Skipped CSV rows</CardTitle></CardHeader>
              <CardContent className="space-y-1 text-sm text-slate-300">
                {data.malformed.map((m) => <p key={m.line}>{m.file} line {m.line} ({m.id ?? "?"}): {m.reason}</p>)}
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Top-role distribution</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {data.summary.roleDistribution.map((r) => {
                  const max = Math.max(...data.summary.roleDistribution.map((x) => x.students));
                  return (
                    <div key={r.role} className="flex items-center gap-3 text-xs">
                      <span className="w-44 shrink-0 truncate text-right text-slate-400">{r.role}</span>
                      <div className="h-5 flex-1 rounded bg-white/[0.04]">
                        <div className="flex h-5 items-center justify-end rounded bg-teal pr-1.5 text-[10px] font-semibold text-ink transition-all" style={{ width: `${(r.students / max) * 100}%` }}>{r.students}</div>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Profile completeness</CardTitle><CardDescription>Average {Math.round(data.summary.avgCompleteness)}%</CardDescription></CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer>
                  <BarChart data={data.summary.completeness}>
                    <CartesianGrid stroke="#334155" vertical={false} />
                    <XAxis dataKey="range" stroke="#94a3b8" fontSize={11} />
                    <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={11} />
                    <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} contentStyle={{ background: "#0F172A", border: "1px solid #334155", borderRadius: 8 }} />
                    <Bar dataKey="students" radius={[4, 4, 0, 0]}>
                      {data.summary.completeness.map((_, i) => <Cell key={i} fill={i < 2 ? "#F59E0B" : "#14B8A6"} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Per-student results</CardTitle><CardDescription>Ran {new Date(data.ranAt).toLocaleString("en-IN")}</CardDescription></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-400">
                  <tr><th className="py-2">ID</th><th>Name</th><th>Top role</th><th>Fit (low–high · point)</th><th>Complete</th><th>Path</th><th>Flags</th></tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id} className="border-t border-white/5 align-top">
                      <td className="py-2 text-xs text-slate-500">{r.externalId}</td>
                      <td>{r.name}</td>
                      <td className="text-slate-300">{r.topRole}<p className="text-[11px] text-slate-500">then {r.second}</p></td>
                      <td className="num text-xs">{Math.round(r.fit.low * 100)}–{Math.round(r.fit.high * 100)}% · {Math.round(r.fit.point * 100)}%</td>
                      <td className="num text-xs">{r.completeness}%</td>
                      <td className="num text-xs">{r.pathSteps} steps</td>
                      <td className="max-w-xs"><div className="flex flex-wrap gap-1">{r.flags.map((f) => <Badge key={f} variant={flagVariant(f)}>{f}</Badge>)}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <p className="text-xs text-slate-400">{label}</p>
        <p className="num mt-1 text-2xl font-bold">{value}</p>
      </CardContent>
    </Card>
  );
}
