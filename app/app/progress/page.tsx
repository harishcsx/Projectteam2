"use client";
import { useState } from "react";
import { Lock, Snowflake } from "lucide-react";
import { api } from "@/lib/client";
import { useApi } from "@/lib/useApi";
import type { ProgressView } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { GoalRing, StreakFlame, XpBar } from "@/components/ProgressWidgets";
import { MilestoneIcon } from "@/components/MilestoneIcon";
import { Loading } from "@/components/Loading";
import { toast } from "@/components/Toaster";
import { cn } from "@/lib/utils";

const DOW = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

function heat(minutes: number) {
  if (minutes === 0) return "bg-white/[0.05]";
  if (minutes < 20) return "bg-teal/25";
  if (minutes < 40) return "bg-teal/45";
  if (minutes < 60) return "bg-teal/70";
  return "bg-teal";
}

export default function ProgressPage() {
  const { data, loading, error, reload } = useApi<ProgressView>("/api/progress");
  const [goal, setGoal] = useState<number | null>(null);
  if (loading && !data) return <Loading />;
  if (error || !data) return <p className="text-coral-soft">{error}</p>;
  const g = goal ?? data.weekly.goal;

  async function saveGoal() {
    await api("/api/progress/goal", { method: "PATCH", json: { weeklyGoalMinutes: g } });
    toast("Weekly goal updated", [`${g} minutes per week. Small and steady wins.`]);
    reload();
  }

  const earned = data.milestones.filter((m) => m.earned).length;
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Progress</h1>
        <p className="text-sm text-slate-400">Consistency over intensity. Missed days use a freeze automatically, no guilt.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="md:col-span-2"><CardContent className="pt-5"><StreakFlame {...data.streak} /></CardContent></Card>
        <Stat label="Best streak" value={`${data.streak.best} days`} />
        <Stat label="Active days" value={`${data.totals.activeDays}`} sub={`${Math.round(data.totals.minutes / 60)}h learned · ${data.totals.freezesUsed} freeze${data.totals.freezesUsed === 1 ? "" : "s"} used`} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Last 12 weeks</CardTitle>
          <CardDescription>Each square is a day (IST). Snowflakes are days a freeze protected your streak.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <div className="flex gap-1.5">
            <div className="mr-1 flex flex-col gap-1.5 pt-0.5">
              {DOW.map((d, i) => <span key={i} className="h-4 text-[10px] leading-4 text-slate-500">{d}</span>)}
            </div>
            {data.heatmap.map((col, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                {col.map((c) => (
                  <Tooltip key={c.date}>
                    <TooltipTrigger asChild>
                      <div className={cn("grid h-4 w-4 place-items-center rounded-[4px]", c.future ? "bg-transparent" : c.freezeUsed ? "bg-sky-400/20" : heat(c.minutes), c.date === data.today && "ring-1 ring-amber")}>
                        {c.freezeUsed && <Snowflake className="h-2.5 w-2.5 text-sky-300" />}
                      </div>
                    </TooltipTrigger>
                    {!c.future && (
                      <TooltipContent>
                        {c.date}: {c.freezeUsed ? "freeze used" : `${c.minutes} min · ${c.xp} XP`}
                      </TooltipContent>
                    )}
                  </Tooltip>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
            Less {[0, 10, 30, 50, 70].map((m) => <span key={m} className={cn("h-3 w-3 rounded-[3px]", heat(m))} />)} More
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>XP and level</CardTitle><CardDescription>Steps give 10 XP per catalog hour, quizzes 25, proof 15.</CardDescription></CardHeader>
          <CardContent><XpBar xp={data.xp} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Weekly goal</CardTitle><CardDescription>Week runs Monday to Sunday.</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <GoalRing minutes={data.weekly.minutes} goal={data.weekly.goal} size={76} />
            <div className="flex items-center gap-2">
              <input type="range" min={60} max={600} step={30} value={g} onChange={(e) => setGoal(Number(e.target.value))} className="accent-teal" />
              <span className="num w-16 text-sm">{g} min</span>
              <Button size="sm" variant="outline" onClick={saveGoal} disabled={g === data.weekly.goal}>Save</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Milestones <span className="num text-sm font-normal text-slate-400">{earned} / {data.milestones.length}</span></CardTitle>
          {data.next && <CardDescription>Next up: <span className="text-amber-soft">{data.next.label}</span></CardDescription>}
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.milestones.map((m) => (
            <div key={m.id} className={cn("rounded-xl border p-4", m.earned ? "border-amber/30 bg-amber/[0.06]" : "border-white/5 bg-ink/30")}>
              <div className="flex items-center gap-3">
                <div className={cn("grid h-11 w-11 place-items-center rounded-xl", m.earned ? "bg-gradient-to-br from-teal to-amber" : "bg-white/5")}>
                  {m.earned ? <MilestoneIcon name={m.icon} className="h-5 w-5 text-ink" /> : <Lock className="h-4 w-4 text-slate-500" />}
                </div>
                <div className="min-w-0">
                  <p className={cn("font-medium", !m.earned && "text-slate-400")}>{m.title}</p>
                  <p className="num text-xs text-amber-soft/80">+{m.xp} XP</p>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-400">{m.earned ? `${m.description} ${m.achievedAt ? `· ${new Date(m.achievedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}` : `How to earn: ${m.howTo}`}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <p className="text-xs text-slate-400">{label}</p>
        <p className="num mt-1 text-2xl font-bold">{value}</p>
        {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
      </CardContent>
    </Card>
  );
}
