"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Loader2, Wand2 } from "lucide-react";
import { api } from "@/lib/client";
import { completeness } from "@/lib/engine/evidence";
import { RIASEC_QUESTIONS } from "@/lib/config/interests";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FitRing } from "@/components/FitRing";
import { CloudinaryUpload } from "@/components/Upload";
import { toast } from "@/components/Toaster";

type Clarify = { skillId: string; name: string; question: string; impact: number };
type Result = { source: string; flags: string[]; skillsFound: number; completeness: number; overview: { hero: { title: string; fit: { low: number; point: number; high: number } }; strengths: { name: string }[] } };

const SAMPLE = `I'm a third-year BTech CSE student. I built a college event app in React with 400 registrations and a small Node.js backend with MongoDB. I use Git daily and deployed it on AWS. Completed the NPTEL Programming in Java course. Never used Python though. Interested in full stack and product.`;

const split = (s: string) => s.split(/[;,\n]/).map((x) => x.trim()).filter(Boolean);
const lines = (s: string) => s.split(/\n/).map((x) => x.trim()).filter(Boolean);

function liveTextCompleteness(t: string) {
  return completeness({
    bio: t,
    degree: /\b(btech|b\.tech|bca|mca|bsc|be|mtech)\b/i.test(t) ? "x" : null,
    branch: /\b(cse|it|ece|eee|mechanical|civil|computer)\b/i.test(t) ? "x" : null,
    year: /\b(first|second|third|fourth|final|1st|2nd|3rd|4th)[- ]year\b/i.test(t) ? 1 : null,
    skillsCount: (t.match(/\b(python|java|sql|react|node|git|excel|html|css|javascript|docker|linux|aws|figma|tableau|power bi|statistics|pandas|ml)\b/gi) ?? []).length,
    projectsCount: (t.match(/\b(built|developed|created|project|app|dashboard)\b/gi) ?? []).length ? 1 : 0,
    certsCount: /certif|nptel|course/i.test(t) ? 1 : 0,
    internshipsCount: /intern/i.test(t) ? 1 : 0,
    interestsCount: /interest|passion|love|enjoy/i.test(t) ? 1 : 0,
  });
}

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<"input" | "clarify" | "riasec">("input");
  const [tab, setTab] = useState("text");
  const [text, setText] = useState("");
  const [form, setForm] = useState({ degree: "", branch: "", year: "", skills: "", projects: "", certifications: "", internships: "", interests: "", bio: "" });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [questions, setQuestions] = useState<Clarify[]>([]);
  const [answers, setAnswers] = useState<Record<string, "yes" | "some" | "no">>({});
  const [riasec, setRiasec] = useState<Record<string, number>>({});
  const [goal, setGoal] = useState(180);
  const [uploads, setUploads] = useState<{ avatarUrl?: string; resumeUrl?: string }>({});

  useEffect(() => {
    api<{ rawText: string | null } | null>("/api/profile").then((p) => {
      if (p?.rawText && !p.rawText.startsWith("{")) setText(p.rawText);
    });
  }, []);

  const live = useMemo(() => {
    if (tab === "text") return liveTextCompleteness(text);
    return completeness({
      bio: form.bio,
      degree: form.degree,
      branch: form.branch,
      year: form.year ? 1 : null,
      skillsCount: split(form.skills).length,
      projectsCount: lines(form.projects).length,
      certsCount: lines(form.certifications).length,
      internshipsCount: lines(form.internships).length,
      interestsCount: split(form.interests).length,
    });
  }, [tab, text, form]);

  async function analyse() {
    setBusy(true);
    try {
      const body =
        tab === "text"
          ? { mode: "text", text, ...uploads }
          : {
              mode: "form",
              ...uploads,
              form: {
                degree: form.degree || null,
                branch: form.branch || null,
                year: form.year ? Number(form.year) : null,
                skills: split(form.skills),
                projects: lines(form.projects),
                certifications: lines(form.certifications),
                internships: lines(form.internships),
                interests: split(form.interests),
                bio: form.bio || null,
              },
            };
      const r = await api<Result>("/api/profile", { json: body });
      setResult(r);
      const q = await api<Clarify[]>("/api/profile/clarify");
      setQuestions(q);
      setStep(q.length ? "clarify" : "riasec");
    } catch (e) {
      toast("Could not analyse your profile", [(e as Error).message]);
    } finally {
      setBusy(false);
    }
  }

  async function saveClarify() {
    setBusy(true);
    try {
      const list = Object.entries(answers).map(([skillId, answer]) => ({ skillId, answer }));
      if (list.length) await api("/api/profile/clarify", { json: { answers: list } });
      setStep("riasec");
    } finally {
      setBusy(false);
    }
  }

  async function finish(skip = false) {
    setBusy(true);
    try {
      const scores = Object.entries(riasec).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
      const code = scores.slice(0, 3).map(([k]) => k).join("");
      if (!skip && code) await api("/api/profile/riasec", { json: { code, weeklyGoalMinutes: goal } });
      else await api("/api/progress/goal", { method: "PATCH", json: { weeklyGoalMinutes: goal } });
      router.push("/app");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-center gap-3 text-sm">
        {["Tell us about you", "Quick questions", "Interests"].map((l, i) => {
          const idx = ["input", "clarify", "riasec"].indexOf(step);
          return (
            <div key={l} className="flex items-center gap-3">
              <span className={`num grid h-7 w-7 place-items-center rounded-full text-xs ${i <= idx ? "bg-teal text-ink" : "bg-white/10 text-slate-400"}`}>{i + 1}</span>
              <span className={i === idx ? "text-slate-100" : "text-slate-500"}>{l}</span>
              {i < 2 && <span className="h-px w-8 bg-white/10" />}
            </div>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {step === "input" && (
          <motion.div key="input" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="grid gap-6 lg:grid-cols-[1fr_260px]">
            <Card>
              <CardHeader>
                <CardTitle className="text-2xl">Tell us about you</CardTitle>
                <CardDescription>Write it your way. We only count what you tell us, and never treat silence as a missing skill.</CardDescription>
              </CardHeader>
              <CardContent>
                <Tabs value={tab} onValueChange={setTab}>
                  <TabsList>
                    <TabsTrigger value="text">Just type</TabsTrigger>
                    <TabsTrigger value="form">Form</TabsTrigger>
                  </TabsList>
                  <TabsContent value="text" className="space-y-3">
                    <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste your resume or write a few lines: degree, year, projects (with results), internships, certificates, skills, interests. Mention anything you have NOT used too." />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setText(SAMPLE)}><Wand2 className="h-4 w-4" /> Use a sample</Button>
                      <div className="flex flex-wrap gap-2">
                        <CloudinaryUpload kind="resume" accept="application/pdf" label="Resume PDF" onUploaded={(u) => setUploads((x) => ({ ...x, resumeUrl: u }))} />
                        <CloudinaryUpload kind="avatar" accept="image/*" label="Avatar" onUploaded={(u) => setUploads((x) => ({ ...x, avatarUrl: u }))} />
                      </div>
                    </div>
                  </TabsContent>
                  <TabsContent value="form" className="grid gap-4 sm:grid-cols-3">
                    <Field label="Degree"><Input value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })} placeholder="BTech" /></Field>
                    <Field label="Branch"><Input value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} placeholder="CSE" /></Field>
                    <Field label="Year"><Input type="number" min={1} max={5} value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} placeholder="3" /></Field>
                    <Field label="Skills (comma separated)" className="sm:col-span-3"><Input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="Python, SQL, reactjs, Git" /></Field>
                    <Field label="Projects (one per line, add results)" className="sm:col-span-3"><Textarea rows={3} value={form.projects} onChange={(e) => setForm({ ...form, projects: e.target.value })} placeholder="Sales dashboard in Power BI used by 3 store managers" /></Field>
                    <Field label="Certifications (one per line)" className="sm:col-span-3 lg:col-span-1"><Textarea rows={2} className="min-h-[70px]" value={form.certifications} onChange={(e) => setForm({ ...form, certifications: e.target.value })} placeholder="AWS Certified Cloud Practitioner" /></Field>
                    <Field label="Internships (one per line)" className="sm:col-span-3 lg:col-span-1"><Textarea rows={2} className="min-h-[70px]" value={form.internships} onChange={(e) => setForm({ ...form, internships: e.target.value })} placeholder="Backend intern at a fintech (2 months)" /></Field>
                    <Field label="Interests" className="sm:col-span-3 lg:col-span-1"><Textarea rows={2} className="min-h-[70px]" value={form.interests} onChange={(e) => setForm({ ...form, interests: e.target.value })} placeholder="data, design" /></Field>
                    <Field label="Short bio (optional)" className="sm:col-span-3"><Input value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Anything else, e.g. 'never used SQL'" /></Field>
                  </TabsContent>
                </Tabs>
                <Button size="lg" className="mt-6 w-full" onClick={analyse} disabled={busy || (tab === "text" ? !text.trim() : !Object.values(form).some(Boolean))}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Analyse my profile
                </Button>
              </CardContent>
            </Card>
            <Card className="h-fit">
              <CardHeader className="items-center text-center">
                <CardTitle>Profile completeness</CardTitle>
                <CardDescription>More detail = narrower, more honest ranges.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center">
                <FitRing fit={{ low: live / 100, point: live / 100, high: live / 100 }} size={150} label="complete" />
                <ul className="mt-4 space-y-1 text-xs text-slate-400">
                  <li>Projects with results count the most</li>
                  <li>Internships and certificates are strong proof</li>
                  <li>Say what you have NOT used, too</li>
                </ul>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {step === "clarify" && result && (
          <motion.div key="clarify" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6">
            <Card>
              <CardContent className="flex flex-wrap items-center gap-6 pt-6">
                <CheckCircle2 className="h-10 w-10 text-teal" />
                <div className="flex-1">
                  <p className="text-lg font-semibold">
                    Found {result.skillsFound} skills · best fit <span className="text-teal">{result.overview.hero.title}</span> ({Math.round(result.overview.hero.fit.low * 100)}–{Math.round(result.overview.hero.fit.high * 100)}%)
                  </p>
                  <p className="text-sm text-slate-400">Read by {result.source === "gemini" ? "Gemini" : "the built-in extractor"} · completeness {result.completeness}%</p>
                  {result.flags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {result.flags.slice(0, 8).map((f) => <Badge key={f} variant="muted">{f.replace(":", ": ")}</Badge>)}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
            <div>
              <h2 className="text-xl font-bold">Three quick questions</h2>
              <p className="text-sm text-slate-400">These are the unknowns that would change your role ranking the most.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {questions.map((q) => (
                <Card key={q.skillId} className="p-5">
                  <p className="font-display text-lg font-semibold">{q.name}</p>
                  <p className="mt-1 text-sm text-slate-400">{q.question}</p>
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {(["yes", "some", "no"] as const).map((a) => (
                      <button key={a} onClick={() => setAnswers({ ...answers, [q.skillId]: a })} className={`rounded-lg border py-2 text-sm capitalize ${answers[q.skillId] === a ? (a === "no" ? "border-coral/60 bg-coral/10 text-coral-soft" : "border-teal bg-teal/15 text-teal-soft") : "border-white/10 hover:bg-white/5"}`}>
                        {a === "no" ? "Not yet" : a}
                      </button>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setStep("riasec")}>Skip</Button>
              <Button onClick={saveClarify} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Continue</Button>
            </div>
          </motion.div>
        )}

        {step === "riasec" && (
          <motion.div key="riasec" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <Card>
              <CardHeader>
                <CardTitle className="text-2xl">What do you enjoy?</CardTitle>
                <CardDescription>Six quick statements (RIASEC). This gives you an Interest Fit badge worth 15%. It never overrides your skills.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {RIASEC_QUESTIONS.map((q) => (
                  <div key={q.code} className="flex flex-col gap-2 rounded-xl border border-white/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm">{q.text}</span>
                    <div className="flex gap-1.5">
                      {[
                        [0, "Not me"],
                        [1, "Somewhat"],
                        [2, "Very me"],
                      ].map(([v, l]) => (
                        <button key={v} onClick={() => setRiasec({ ...riasec, [q.code]: v as number })} className={`rounded-md border px-3 py-1.5 text-xs ${riasec[q.code] === v ? "border-teal bg-teal/15 text-teal-soft" : "border-white/10 hover:bg-white/5"}`}>
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex flex-col gap-2 rounded-xl border border-white/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm">Weekly learning goal</span>
                  <div className="flex gap-1.5">
                    {[90, 180, 300, 420].map((g) => (
                      <button key={g} onClick={() => setGoal(g)} className={`num rounded-md border px-3 py-1.5 text-xs ${goal === g ? "border-amber bg-amber/15 text-amber-soft" : "border-white/10 hover:bg-white/5"}`}>
                        {g / 60}h
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="ghost" onClick={() => finish(true)} disabled={busy}>Skip quiz</Button>
                  <Button onClick={() => finish(false)} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} See my cockpit</Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}
