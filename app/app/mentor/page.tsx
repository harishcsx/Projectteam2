"use client";
import { ExternalLink, Flame, Hand } from "lucide-react";
import { useApi } from "@/lib/useApi";
import type { Range } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Loading } from "@/components/Loading";

type Cohort = {
  roles: { id: string; title: string }[];
  rows: { skillId: string; name: string; totalGaps: number; cells: ({ roleId: string; rate: number; gaps: number; total: number } | null)[] }[];
  resources: { id: string; title: string; provider: string; url: string | null; hours: number; type: string; students: number; skills: string[] }[];
  students: { id: string; name: string; externalId: string | null; topRole: string; fit: Range; completeness: number; streak: number; lastActiveDate: string | null; inactiveDays: number | null; nudge: boolean }[];
};

const shade = (r: number) => `rgba(245, 158, 11, ${0.08 + r * 0.85})`;

export default function MentorPage() {
  const { data, loading, error } = useApi<Cohort>("/api/mentor/cohort");
  if (loading && !data) return <Loading />;
  if (error || !data) return <p className="text-coral-soft">{error}</p>;
  const nudges = data.students.filter((s) => s.nudge).length;
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Mentor view</h1>
        <p className="text-sm text-slate-400">{data.students.length} students · {nudges} could use a friendly nudge</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cohort gap heatmap</CardTitle>
          <CardDescription>Share of students (who have the role in their top 3) for whom the skill is still a next skill. Darker = more common gap.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 bg-surface" />
                {data.roles.map((r) => (
                  <th key={r.id} className="h-28 w-9 align-bottom font-normal text-slate-400">
                    <div className="mx-auto w-4 origin-bottom-left translate-x-3 -rotate-45 whitespace-nowrap">{r.title}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.filter((r) => r.totalGaps > 0).map((row) => (
                <tr key={row.skillId}>
                  <td className="sticky left-0 whitespace-nowrap bg-surface pr-3 text-right text-slate-300">{row.name}</td>
                  {row.cells.map((c, i) => (
                    <td key={i} className="h-7 w-9 p-0">
                      {c ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="num grid h-7 w-9 place-items-center rounded text-[10px] text-ink" style={{ background: shade(c.rate) }}>
                              {c.rate >= 0.5 ? Math.round(c.rate * 100) : ""}
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>{row.name} for {data.roles[i].title}: {c.gaps}/{c.total} students</TooltipContent>
                        </Tooltip>
                      ) : (
                        <div className="h-7 w-9 rounded bg-white/[0.02]" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader>
            <CardTitle>Students</CardTitle>
            <CardDescription>Sorted by who has been away longest. Nudge kindly; streak freezes already forgive one-off misses.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-400">
                <tr><th className="py-2">Student</th><th>Top role</th><th>Fit</th><th>Profile</th><th>Streak</th><th>Last active</th><th /></tr>
              </thead>
              <tbody>
                {[...data.students].sort((a, b) => (b.inactiveDays ?? 999) - (a.inactiveDays ?? 999)).map((s) => (
                  <tr key={s.id} className="border-t border-white/5">
                    <td className="py-2">{s.name} <span className="text-xs text-slate-500">{s.externalId}</span></td>
                    <td className="text-slate-300">{s.topRole}</td>
                    <td className="num text-xs">{Math.round(s.fit.low * 100)}–{Math.round(s.fit.high * 100)}%</td>
                    <td className="num text-xs">{s.completeness}%</td>
                    <td><span className="inline-flex items-center gap-1"><Flame className={`h-3.5 w-3.5 ${s.streak ? "text-amber" : "text-slate-600"}`} /><span className="num">{s.streak}</span></span></td>
                    <td className="text-xs text-slate-400">{s.lastActiveDate ? `${s.lastActiveDate} (${s.inactiveDays}d)` : "never"}</td>
                    <td>{s.nudge && <Badge variant="amber"><Hand className="h-3 w-3" /> nudge</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Most-needed resources</CardTitle>
            <CardDescription>What the planner would hand out for the cohort&apos;s top gaps.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.resources.map((r) => (
              <div key={r.id} className="rounded-xl border border-white/5 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">{r.title}</p>
                  {r.url && <a href={r.url} target="_blank" rel="noreferrer" className="text-teal"><ExternalLink className="h-4 w-4" /></a>}
                </div>
                <p className="text-xs text-slate-400">{r.provider} · {r.hours}h · for {r.skills.join(", ")}</p>
                <p className="num mt-1 text-xs text-amber-soft">{r.students} student{r.students === 1 ? "" : "s"}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
