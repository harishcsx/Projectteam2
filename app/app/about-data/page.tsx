import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EVIDENCE_WEIGHTS, FIT } from "@/lib/config/weights";
import { EVIDENCE_LABEL } from "@/components/StateBadge";

const SOURCES = [
  { title: "Skills", body: "57 skills named after industry-standard terms, aligned with Lightcast Open Skills and O*NET technology skills, with a prerequisite graph (data/skills.csv) and common aliases and typos (data/skill_aliases.csv)." },
  { title: "Job roles", body: "12 entry-level roles with required and preferred skills at levels 1 to 4, plus a Holland (RIASEC) code for interest fit (data/job_roles.csv)." },
  { title: "Learning resources", body: "42 real, public courses and practice sites (Harvard CS50, Kaggle Learn, Microsoft Learn, MDN, The Odin Project, fast.ai, Hugging Face and more). URLs are used exactly as listed and never invented. In-app projects and 5-question quick checks fill skills with no listed resource; they have no URL." },
  { title: "Students", body: "40 synthetic Indian college students (BTech, BCA, MCA, BSc across CSE, IT, ECE, EEE, Mechanical, Civil). Edge cases are included on purpose: free-text-only bios, typos and synonyms, explicit negation, near-empty profiles, conflicting interests, strong projects with an empty skill list, non-CS branches, a duplicate ID and a malformed row (both skipped and reported)." },
];

const ASSUMPTIONS = [
  "Missing information is not proof of a missing skill. Only an explicit statement (\"never used Python\") makes a skill a true gap.",
  "The language model only extracts and rephrases. Every score, gap, tree state and path step comes from the deterministic engine in lib/engine, so results are explainable and reproducible.",
  "Scores are always ranges. The low end counts only proven evidence; the high end assumes unknown skills go your way.",
  "Confidence combines evidence with noisy-OR: 1 − Π(1 − wᵢ). Two listed mentions (0.5 each) give 0.75; an internship alone gives 0.9.",
  "Interest fit (RIASEC quiz or stated interests) is 15% of the fit and never overrides skills.",
  "Resource effectiveness is learned from every student (Beta(α, β) bandit): completions rated 3+ raise α, skips and low ratings raise β.",
  "Streak days use Asia/Kolkata time. A missed day uses a freeze automatically; one freeze is earned per 7-day run (max 2).",
  "Quiz results are graded in the browser for speed; this is a learning aid, not an exam.",
];

export default function AboutData() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">About the data</h1>
        <p className="text-sm text-slate-400">What SkillScope knows, where it comes from, and the assumptions behind every number.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {SOURCES.map((s) => (
          <Card key={s.title}>
            <CardHeader className="pb-2"><CardTitle>{s.title}</CardTitle></CardHeader>
            <CardContent className="text-sm leading-relaxed text-slate-400">{s.body}</CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle>Assumptions</CardTitle></CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm text-slate-300">
            {ASSUMPTIONS.map((a) => <li key={a} className="flex gap-2"><span className="text-teal">•</span>{a}</li>)}
          </ul>
        </CardContent>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle>Evidence weights</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <tbody>
                {Object.entries(EVIDENCE_WEIGHTS).map(([k, w]) => (
                  <tr key={k} className="border-t border-white/5"><td className="py-1.5 text-slate-300">{EVIDENCE_LABEL[k] ?? k}</td><td className="num text-right">{w}</td></tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle>Role fit formula</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-400">
            <p className="num rounded-lg bg-ink/60 p-3 text-slate-200">Fit = {FIT.wRequired}·Required + {FIT.wPreferred}·Preferred + {FIT.wInterest}·Interest</p>
            <p>Per skill: evidenced → confidence × min(1, your level / required level); bridge from a neighbouring skill → {FIT.bridgeFactor} × its confidence; not shown yet → low {FIT.unknown.low}, point {FIT.unknown.point}, high {FIT.unknown.high}; stated absent → 0.</p>
            <p>Gap priority = importance × (1 − coverage) × (1 + 0.5 × roles sharing the gap) / √hours.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
