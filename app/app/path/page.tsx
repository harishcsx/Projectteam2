"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, ExternalLink, FlaskConical, History, Loader2, Lock, Play, RefreshCw, SkipForward, Star, Timer } from "lucide-react";
import { api } from "@/lib/client";
import { emitProgress, useApi } from "@/lib/useApi";
import type { Range } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FitRing } from "@/components/FitRing";
import { Loading } from "@/components/Loading";
import { toast } from "@/components/Toaster";
import { PASS_MARK, QuizDialog } from "@/components/QuizDialog";
import { cn } from "@/lib/utils";

type Step = {
  id: string;
  order: number;
  status: "LOCKED" | "AVAILABLE" | "IN_PROGRESS" | "DONE" | "SKIPPED";
  skill: { id: string; name: string; category: string };
  mastery: number;
  skillState: string;
  resource: { id: string; title: string; provider: string; type: string; level: number; hours: number; cost: string; url: string | null; effectiveness: number; ratings: number } | null;
  estMinutes: number | null;
  estLabel: string | null;
  note: string | null;
  ifThenPlan: string | null;
  actualMinutes: number | null;
  selfRating: number | null;
  completedAt: string | null;
};
type PathResp = { id: string; version: number; role: { id: string; title: string }; paceFactor: number; history: { version: number; at: string; trigger: string; changes: string[] }[]; steps: Step[] } | null;
type EventResp = { changes: string[]; version: number; xp: number; milestones: { title: string }[]; comeback: boolean };
type WhatIf = { roleId: string; title: string; before: Range; after: Range }[];

const STATUS: Record<Step["status"], { label: string; cls: string }> = {
  DONE: { label: "Done", cls: "border-teal bg-teal text-ink" },
  IN_PROGRESS: { label: "In progress", cls: "border-teal bg-ink text-teal" },
  AVAILABLE: { label: "Ready", cls: "border-amber bg-ink text-amber" },
  LOCKED: { label: "Locked", cls: "border-slate-600 bg-ink text-slate-500" },
  SKIPPED: { label: "Skipped", cls: "border-slate-600 bg-ink text-slate-400" },
};

export default function PathPage() {
  const { data: path, loading, error, reload } = useApi<PathResp>("/api/path");
  const [busy, setBusy] = useState<string | null>(null);
  const [completeStep, setCompleteStep] = useState<Step | null>(null);
  const [quizStep, setQuizStep] = useState<Step | null>(null);
  const [whatIfIds, setWhatIfIds] = useState<string[]>([]);
  const [whatIf, setWhatIf] = useState<WhatIf | null>(null);

  const upcoming = useMemo(() => path?.steps.filter((s) => s.status !== "DONE" && s.status !== "SKIPPED" && s.resource) ?? [], [path]);

  const runWhatIf = useCallback(
    async (ids: string[]) => {
      if (!path) return;
      setWhatIf(await api<WhatIf>("/api/whatif", { json: { resourceIds: ids, roleIds: [path.role.id] } }));
    },
    [path],
  );
  useEffect(() => {
    runWhatIf(whatIfIds).catch(() => undefined);
  }, [whatIfIds, runWhatIf]);

  async function build() {
    setBusy("build");
    try {
      await api("/api/path", { json: {} });
      await reload();
      toast("Your path is ready", ["Steps are ordered by prerequisites, then by impact per hour."]);
    } finally {
      setBusy(null);
    }
  }

  async function event(step: Step, kind: string, extra: Record<string, number> = {}) {
    setBusy(step.id + kind);
    try {
      const r = await api<EventResp>(`/api/path/steps/${step.id}/event`, { json: { kind, ...extra } });
      const lines = [...r.changes];
      if (r.xp) lines.unshift(`+${r.xp} XP`);
      if (r.comeback) lines.unshift("Welcome back, let's start a new run.");
      toast(kind === "STARTED" ? (extra.minutes ? "Time logged" : "Step started") : `Path updated · v${r.version}`, lines);
      setWhatIfIds([]);
      await reload();
      emitProgress();
    } catch (e) {
      toast("Could not update the step", [(e as Error).message]);
    } finally {
      setBusy(null);
    }
  }

  async function savePlan(step: Step, text: string) {
    if ((step.ifThenPlan ?? "") === text) return;
    const r = await api<{ milestones: string[] }>(`/api/path/steps/${step.id}`, { method: "PATCH", json: { ifThenPlan: text } });
    toast("Plan saved", ["People who plan when and where are far more likely to follow through.", ...r.milestones.map((m) => `Milestone unlocked: ${m}`)]);
    emitProgress();
    reload();
  }

  if (loading && !path) return <Loading />;
  if (error) return <p className="text-coral-soft">{error}</p>;
  if (!path)
    return (
      <Card className="mx-auto mt-16 max-w-xl text-center">
        <CardHeader className="items-center">
          <CardTitle className="text-2xl">No learning path yet</CardTitle>
          <CardDescription>We will plan the smallest set of steps that moves your best-fit role the most.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="lg" onClick={build} disabled={busy === "build"}>{busy === "build" && <Loader2 className="h-4 w-4 animate-spin" />} Build my path</Button>
        </CardContent>
      </Card>
    );

  const done = path.steps.filter((s) => s.status === "DONE").length;
  const remaining = upcoming.reduce((t, s) => t + (s.estMinutes ?? 0), 0);
  const fit = whatIf?.[0];

  return (
    <div className="mx-auto grid max-w-7xl gap-6 xl:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">Learning path · v{path.version}</p>
            <h1 className="text-2xl font-bold">Toward {path.role.title}</h1>
            <p className="mt-1 text-sm text-slate-400">
              {done} of {path.steps.length} steps done · about <span className="num text-slate-200">{Math.round((remaining / 60) * 10) / 10}h</span> left at your pace (
              <span className="num">{path.paceFactor.toFixed(2)}×</span>)
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm"><Link href="/app/tree">View tree</Link></Button>
            <Button variant="ghost" size="sm" onClick={build} disabled={!!busy}><RefreshCw className="h-4 w-4" /> Rebuild</Button>
          </div>
        </div>
        <Progress value={(done / Math.max(1, path.steps.length)) * 100} className="h-2" />

        <ol className="relative space-y-4 border-l border-white/10 pl-6">
          {path.steps.map((s, idx) => {
            const st = STATUS[s.status];
            const active = s.status === "AVAILABLE" || s.status === "IN_PROGRESS";
            return (
              <li key={s.id} className="relative">
                <span className={cn("absolute -left-[37px] top-4 grid h-6 w-6 place-items-center rounded-full border-2 text-[10px] font-bold", st.cls)}>
                  {s.status === "DONE" ? <CheckCircle2 className="h-4 w-4" /> : s.status === "LOCKED" ? <Lock className="h-3 w-3" /> : idx + 1}
                </span>
                <Card className={cn("p-4", s.status === "LOCKED" && "opacity-60", s.status === "SKIPPED" && "opacity-50", s.status === "IN_PROGRESS" && "border-teal/40")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-semibold">{s.skill.name}</h3>
                        <Badge variant={s.status === "AVAILABLE" ? "amber" : s.status === "DONE" || s.status === "IN_PROGRESS" ? "default" : "muted"}>{st.label}</Badge>
                      </div>
                      {s.note && <p className="mt-0.5 text-xs text-slate-400">{s.note}</p>}
                    </div>
                    <div className="w-32 text-right">
                      <p className="text-[11px] text-slate-500">mastery</p>
                      <Progress value={s.mastery * 100} className="mt-1 h-1.5" />
                      <p className="num mt-0.5 text-xs text-slate-300">{Math.round(s.mastery * 100)}%</p>
                    </div>
                  </div>

                  {s.resource ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-ink/50 p-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {s.resource.url ? (
                            <a href={s.resource.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-teal">
                              {s.resource.title} <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            s.resource.title
                          )}
                        </p>
                        <p className="text-xs text-slate-400">
                          {s.resource.provider} · {s.resource.type.toLowerCase()} · level {s.resource.level} · {s.resource.cost} ·{" "}
                          <span className="text-teal-soft">{Math.round(s.resource.effectiveness * 100)}% effective</span> ({s.resource.ratings} signals)
                        </p>
                      </div>
                      {s.status !== "DONE" && s.estLabel && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                          <Clock className="h-3.5 w-3.5 text-teal" /> At your pace this takes {s.estLabel}
                        </span>
                      )}
                      {s.status === "DONE" && (
                        <span className="text-xs text-slate-400">
                          took {s.actualMinutes ?? "?"} min {s.selfRating ? `· ${"★".repeat(s.selfRating)}` : ""}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-lg border border-dashed border-slate-600 p-3 text-sm text-slate-400">No resource in catalog</p>
                  )}

                  {active && (
                    <>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {s.status === "AVAILABLE" && s.resource?.type !== "QUIZ" && (
                          <Button size="sm" onClick={() => event(s, "STARTED")} disabled={!!busy}>
                            {busy === s.id + "STARTED" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Start
                          </Button>
                        )}
                        {s.status === "IN_PROGRESS" && s.resource?.type !== "QUIZ" && (
                          <>
                            <Button size="sm" onClick={() => setCompleteStep(s)} disabled={!!busy}><CheckCircle2 className="h-4 w-4" /> Complete</Button>
                            <Button size="sm" variant="secondary" onClick={() => event(s, "STARTED", { minutes: 30 })} disabled={!!busy}><Timer className="h-4 w-4" /> Log 30 min</Button>
                          </>
                        )}
                        <Button size="sm" variant="outline" onClick={() => setQuizStep(s)} disabled={!!busy}><FlaskConical className="h-4 w-4" /> {s.resource?.type === "QUIZ" ? "Take quiz" : "Quick check"}</Button>
                        <Button size="sm" variant="ghost" onClick={() => event(s, "SKIPPED")} disabled={!!busy}>
                          {busy === s.id + "SKIPPED" ? <Loader2 className="h-4 w-4 animate-spin" /> : <SkipForward className="h-4 w-4" />} Skip
                        </Button>
                      </div>
                      <IfThen step={s} onSave={savePlan} />
                    </>
                  )}
                  {s.status === "LOCKED" && <p className="mt-2 text-xs text-slate-500">Unlocks when its prerequisites are evidenced or mastered.</p>}
                </Card>
              </li>
            );
          })}
        </ol>
      </div>

      <aside className="space-y-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>What if…</CardTitle>
            <CardDescription>Toggle steps to see how finishing them moves your fit.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex justify-center">{fit ? <FitRing fit={fit.after} size={150} /> : <Loader2 className="h-5 w-5 animate-spin" />}</div>
            {fit && whatIfIds.length > 0 && (
              <p className="mt-2 text-center text-xs text-teal-soft">
                +{Math.round((fit.after.point - fit.before.point) * 100)} points vs today ({Math.round(fit.before.point * 100)}%)
              </p>
            )}
            <div className="mt-4 space-y-1.5">
              {upcoming.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-white/5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-teal"
                    checked={whatIfIds.includes(s.resource!.id)}
                    onChange={(e) => setWhatIfIds(e.target.checked ? [...whatIfIds, s.resource!.id] : whatIfIds.filter((x) => x !== s.resource!.id))}
                  />
                  <span className="flex-1 truncate">{s.skill.name}</span>
                  <span className="num text-xs text-slate-500">{s.estLabel}</span>
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2"><History className="h-4 w-4 text-teal" /> Path history</CardTitle>
            <CardDescription>Every adjustment, and why.</CardDescription>
          </CardHeader>
          <CardContent className="max-h-[480px] space-y-4 overflow-y-auto">
            {path.history.map((h) => (
              <div key={h.version + h.at} className="border-l-2 border-teal/30 pl-3">
                <p className="text-xs text-slate-500">
                  v{h.version} · {new Date(h.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </p>
                <p className="text-sm font-medium">{h.trigger}</p>
                <ul className="mt-1 space-y-0.5 text-xs text-slate-400">
                  {h.changes.map((c, i) => <li key={i}>• {c}</li>)}
                </ul>
              </div>
            ))}
          </CardContent>
        </Card>
      </aside>

      <CompleteDialog
        step={completeStep}
        onClose={() => setCompleteStep(null)}
        onSubmit={(minutes, rating) => {
          const s = completeStep!;
          setCompleteStep(null);
          event(s, "COMPLETED", { actualMinutes: minutes, selfRating: rating });
        }}
      />
      {quizStep && (
        <QuizDialog
          skillId={quizStep.skill.id}
          open={!!quizStep}
          onOpenChange={(o) => !o && setQuizStep(null)}
          onDone={(score) => {
            const s = quizStep;
            setQuizStep(null);
            event(s, score >= PASS_MARK ? "QUIZ_PASSED" : "QUIZ_FAILED", { score });
          }}
        />
      )}
    </div>
  );
}

function IfThen({ step, onSave }: { step: Step; onSave: (s: Step, text: string) => void }) {
  const parse = (t: string | null) => {
    const m = /^If it is (.*?), then I will (.*)$/i.exec(t ?? "");
    return m ? [m[1], m[2]] : ["", ""];
  };
  const [[when, what], set] = useState(parse(step.ifThenPlan));
  const save = () => when.trim() && what.trim() && onSave(step, `If it is ${when.trim()}, then I will ${what.trim()}`);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-400">
      <span>If it is</span>
      <Input className="h-8 w-40" value={when} placeholder="7pm after dinner" onChange={(e) => set([e.target.value, what])} onBlur={save} />
      <span>, then I will</span>
      <Input className="h-8 min-w-[160px] flex-1" value={what} placeholder={`do 30 min of ${step.skill.name}`} onChange={(e) => set([when, e.target.value])} onBlur={save} />
    </div>
  );
}

function CompleteDialog({ step, onClose, onSubmit }: { step: Step | null; onClose: () => void; onSubmit: (minutes: number, rating: number) => void }) {
  const [minutes, setMinutes] = useState(60);
  const [rating, setRating] = useState(4);
  useEffect(() => {
    if (step) setMinutes(step.estMinutes ?? 60);
  }, [step]);
  return (
    <Dialog open={!!step} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Complete {step?.skill.name}</DialogTitle>
        <DialogDescription>Your time and rating tune your pace and help every student get better resources.</DialogDescription>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="mins">Actual minutes spent</Label>
            <Input id="mins" type="number" min={1} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
            {step?.estMinutes ? <p className="text-xs text-slate-500">Estimate at your pace: {step.estLabel}</p> : null}
          </div>
          <div>
            <Label>How useful was this resource?</Label>
            <div className="mt-2 flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setRating(n)} aria-label={`${n} stars`}>
                  <Star className={cn("h-7 w-7", n <= rating ? "fill-amber text-amber" : "text-slate-600")} />
                </button>
              ))}
            </div>
          </div>
          <Button className="w-full" onClick={() => onSubmit(Math.max(1, Math.round(minutes)), rating)}>Mark complete</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
