import Link from "next/link";
import { ArrowRight, GitFork, Radar, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { FadeIn } from "@/components/motion";

const features = [
  {
    icon: Radar,
    title: "Honest role fit",
    body: "Paste your bio or fill a form. See every role as a range, low to high, with the evidence behind each skill. Missing info is never treated as missing skill.",
  },
  {
    icon: GitFork,
    title: "Skill tree that unlocks",
    body: "Your target role becomes an interactive tree of prerequisites. Finish a step and watch the next skills unlock.",
  },
  {
    icon: Sparkles,
    title: "A path that learns you",
    body: "Your pace, ratings and quiz results reshape the plan, and resources that work for students rise for everyone.",
  },
];

export default function Landing() {
  return (
    <main className="relative overflow-hidden">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <header className="container relative flex h-16 items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/app/about-data" className="hidden text-sm text-slate-400 hover:text-slate-200 sm:block">Data & assumptions</Link>
          <Button asChild variant="ghost"><Link href="/login">Log in</Link></Button>
          <Button asChild><Link href="/signup">Sign up</Link></Button>
        </nav>
      </header>

      <section className="container relative pb-16 pt-20 text-center">
        <FadeIn>
          <span className="inline-flex items-center gap-2 rounded-full border border-teal/30 bg-teal/10 px-3 py-1 text-xs text-teal-soft">
            AI student skill and career intelligence
          </span>
          <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">
            See where you stand. <span className="text-teal">Know what to learn next.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-400">
            SkillScope reads your profile, compares it with real job roles, and builds a prioritised learning path as a skill tree that adapts as you go.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Button asChild size="lg"><Link href="/signup">Start free <ArrowRight className="h-4 w-4" /></Link></Button>
            <Button asChild size="lg" variant="outline"><Link href="/login">Try the demo</Link></Button>
          </div>
          <p className="mt-3 text-xs text-slate-500">Demo: student@demo.com / demo1234</p>
        </FadeIn>
      </section>

      <section className="container relative grid gap-5 pb-24 md:grid-cols-3">
        {features.map((f, i) => (
          <FadeIn key={f.title} delay={0.1 * i}>
            <div className="glass h-full rounded-2xl p-6">
              <f.icon className="h-7 w-7 text-teal" />
              <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.body}</p>
            </div>
          </FadeIn>
        ))}
      </section>
    </main>
  );
}
