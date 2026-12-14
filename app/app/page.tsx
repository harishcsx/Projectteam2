"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ChevronDown, Sparkles, UserRoundPen } from "lucide-react";
import { Loading } from "@/components/Loading";
import { useApi } from "@/lib/useApi";
import type { MatchOverview, ProgressView } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { FitRing, RangeBar } from "@/components/FitRing";
import { StateBadge } from "@/components/StateBadge";
import { AddProofButton } from "@/components/AddProof";
import { GoalRing, StreakFlame, XpBar } from "@/components/ProgressWidgets";
import { MilestoneIcon } from "@/components/MilestoneIcon";
import { FadeIn } from "@/components/motion";

export default function Cockpit() {
  const match = useApi<MatchOverview>("/api/match");
  const prog = useApi<ProgressView>("/api/progress");
  const [showAll, setShowAll] = useState(false);
  const m = match.data;
  const p = prog.data;
  const reload = () => {
    match.reload();
    prog.reload();
  };

  if (match.loading && !m) return <Loading />;
  if (match.error) return <p className="text-coral-soft">{match.error}</p>;
  if (!m) return null;

  if (!m.hasProfile)
    return (
      <Card className="mx-auto mt-16 max-w-xl text-center">
        <CardHeader className="items-center">
          <UserRoundPen className="h-10 w-10 text-teal" />
          <CardTitle className="pt-2 text-2xl">Let&apos;s map your skills</CardTitle>
          <CardDescription>Type a few lines about yourself or fill a quick form. Takes two minutes.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild size="lg"><Link href="/app/onboarding">Start onboarding <ArrowRight className="h-4 w-4" /></Link></Button>
        </CardContent>
      </Card>
    );

  const hero = m.hero;
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <FadeIn>
        <h1 className="text-2xl font-bold sm:text-3xl">
          You&apos;re <span className="text-teal">{Math.round(hero.fit.low * 100)}–{Math.round(hero.fit.high * 100)}%</span> of the way to {hero.title}
        </h1>
        <p className="mt-1 text-slate-400">
          Ranges, not fake precision. The low end is what you&apos;ve proven; the high end assumes the {hero.unknownCount} skill{hero.unknownCount === 1 ? "" : "s"} we haven&apos;t seen yet go your way.
        </p>
      </FadeIn>

      {m.sparse && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber/30 bg-amber/10 px-4 py-3 text-sm">
          <span className="text-amber-soft">Your profile is {m.completeness}% complete, so these ranges are wide. A few more lines narrows them a lot.</span>
          <Button asChild size="sm" variant="amber"><Link href="/app/onboarding">Add details</Link></Button>
        </div>
      )}

      {/* progress strip */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card><CardContent className="pt-5">{p ? <StreakFlame {...p.streak} /> : <Skeleton />}</CardContent></Card>
        <Card><CardContent className="pt-5">{p ? <XpBar xp={p.xp} /> : <Skeleton />}</CardContent></Card>
        <Card><CardContent className="pt-5">{p ? <GoalRing minutes={p.weekly.minutes} goal={p.weekly.goal} /> : <Skeleton />}</CardContent></Card>
      </div>

      {/* strengths first */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-teal" /> Your proven strengths</CardTitle>
        </CardHeader>
        <CardContent>
          {m.strengths.length === 0 ? (
            <p className="text-sm text-slate-400">No proven skills yet. Add a project or certificate and they will show up here.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {m.strengths.slice(0, 14).map((s) => (
                <span key={s.skillId} className="inline-flex items-center gap-2 rounded-full border border-teal/25 bg-teal/10 px-3 py-1 text-sm text-teal-soft">
                  {s.name}
                  <span className="num text-[11px] text-teal/80">{Math.round(Math.max(s.confidence, s.mastery) * 100)}%</span>
                </span>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* hero role */}
        <Card className="relative overflow-hidden lg:col-span-2">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-teal/10 blur-3xl" />
          <CardHeader>
            <CardDescription>{m.hasPath ? "Your target role" : "Best fit right now"} · {hero.domain}</CardDescription>
            <CardTitle className="text-2xl">{hero.title}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <FitRing fit={hero.fit} />
            <div className="flex-1 space-y-3">
              <RangeBar label="Required skills" value={hero.required} />
              <RangeBar label="Preferred skills" value={hero.preferred} />
              <RangeBar label="Interest fit" value={hero.interest} />
              <div className="flex flex-wrap gap-2 pt-2">
                <Button asChild><Link href={`/app/roles/${hero.roleId}`}>See evidence and gaps <ArrowRight className="h-4 w-4" /></Link></Button>
                <Button asChild variant="outline"><Link href="/app/path">{m.hasPath ? "Continue path" : "Build my path"}</Link></Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* alternates */}
        <div className="space-y-4">
          {m.alternates.map((a) => (
            <Link key={a.roleId} href={`/app/roles/${a.roleId}`} className="block">
              <Card className="flex items-center gap-4 p-4 transition-colors hover:border-teal/30">
                <FitRing fit={a.fit} size={78} stroke={8} compact label="" />
                <div className="min-w-0">
                  <p className="text-xs text-slate-400">Alternate · {a.domain}</p>
                  <p className="truncate font-display font-semibold">{a.title}</p>
                  <p className="num text-xs text-slate-400">{Math.round(a.fit.low * 100)}–{Math.round(a.fit.high * 100)}%</p>
                </div>
              </Card>
            </Link>
          ))}
          <Button variant="ghost" className="w-full" onClick={() => setShowAll(!showAll)}>
            See all roles <ChevronDown className={`h-4 w-4 transition-transform ${showAll ? "rotate-180" : ""}`} />
          </Button>
        </div>
      </div>

      {showAll && (
        <Card>
          <CardContent className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-3">
            {m.all.map((r, i) => (
              <Link key={r.roleId} href={`/app/roles/${r.roleId}`} className="rounded-xl border border-white/5 p-3 hover:border-teal/30">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">{i + 1}. {r.title}</span>
                  <span className="num text-xs text-slate-400">{Math.round(r.fit.point * 100)}%</span>
                </div>
                <RangeBar value={r.fit} />
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Next skills for {hero.title}</CardTitle>
            <CardDescription>Ranked by impact per hour, boosted when other good-fit roles need them too.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {m.nextSkills.length === 0 && <p className="text-sm text-slate-400">Nothing left to close. You are role ready.</p>}
            {m.nextSkills.map((g, i) => (
              <div key={g.skillId} className="flex flex-col gap-3 rounded-xl border border-white/5 bg-ink/30 p-4 sm:flex-row sm:items-center">
                <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal/15 text-sm text-teal-soft">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{g.name}</span>
                    <StateBadge state={g.state} />
                    {g.rolesSharingGap > 0 && <Badge variant="muted">helps {g.rolesSharingGap} other role{g.rolesSharingGap > 1 ? "s" : ""}</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{g.reason}</p>
                </div>
                {(g.state === "NOT_SHOWN_YET" || g.state === "BRIDGEABLE") && <AddProofButton skillId={g.skillId} skillName={g.name} onAdded={reload} />}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Next milestone</CardTitle>
            <CardDescription>The closest badge you can earn.</CardDescription>
          </CardHeader>
          <CardContent>
            {p?.next ? (
              <div className="flex flex-col items-center text-center">
                <div className="grid h-16 w-16 place-items-center rounded-2xl bg-amber/15">
                  <MilestoneIcon name={p.next.icon} className="h-8 w-8 text-amber" />
                </div>
                <p className="mt-3 font-display text-lg font-semibold">{p.next.title}</p>
                <p className="mt-1 text-sm text-amber-soft">{p.next.label}</p>
                <Progress value={p.next.ratio * 100} className="mt-4" indicatorClassName="bg-amber" />
                <p className="num mt-1 text-xs text-slate-500">{p.next.current} / {p.next.target}</p>
                <Button asChild variant="link" className="mt-2"><Link href="/app/progress">All milestones</Link></Button>
              </div>
            ) : (
              <Skeleton />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Skeleton() {
  return <div className="h-14 animate-pulse rounded-lg bg-white/5" />;
}
