import { describe, expect, it } from "vitest";
import { catalogFromCsv } from "@/lib/data/catalogFromCsv";
import { extractFromText, extractFromForm } from "@/lib/ai/fallbackExtractor";
import { analyzeExtraction } from "@/lib/engine/profile";
import { normalizeSkill } from "@/lib/engine/normalize";
import { noisyOr } from "@/lib/engine/evidence";
import { rankRoles, roleFit } from "@/lib/engine/match";
import { computeGaps } from "@/lib/engine/gaps";
import { planPath } from "@/lib/engine/path";
import { evaluateProfile } from "@/lib/engine/evaluate";
import { updateMastery, updatePace, banditUpdate, difficultyDecision } from "@/lib/engine/adapt";
import { applyActivity, levelFor } from "@/lib/engine/progress";
import { pickClarifyQuestions } from "@/lib/engine/clarify";
import { whatIf } from "@/lib/engine/whatif";
import { loadStudents } from "@/lib/data/csv";

const catalog = catalogFromCsv();
const analyze = (text: string) => analyzeExtraction(extractFromText(text, catalog), catalog, text);
const state = (p: ReturnType<typeof analyze>, skill: string) => p.profile.skills.get(skill)?.state ?? "UNKNOWN";

describe("negation", () => {
  it("marks an explicitly negated skill as STATED_ABSENT", () => {
    const a = analyze("I built a React app with Node.js. Never used Python though.");
    expect(state(a, "Python")).toBe("STATED_ABSENT");
    expect(state(a, "React")).toBe("EVIDENCED");
  });
  it("never marks unmentioned skills as absent", () => {
    const a = analyze("I know SQL and Excel.");
    expect(state(a, "Python")).toBe("UNKNOWN");
    expect([...a.profile.skills.values()].filter((s) => s.state === "STATED_ABSENT")).toHaveLength(0);
  });
  it("gives stated-absent skills zero coverage but unknown skills an optimistic high bound", () => {
    const neg = analyze("Never used SQL.");
    const fit = roleFit(catalog.roles.find((r) => r.id === "Data Analyst")!, catalog, neg.profile);
    const sql = fit.breakdown.find((b) => b.skillId === "SQL")!;
    const excel = fit.breakdown.find((b) => b.skillId === "Microsoft Excel")!;
    expect(sql.coverage).toEqual({ low: 0, point: 0, high: 0 });
    expect(excel.coverage.high).toBe(1);
  });
});

describe("synonyms and typos", () => {
  it.each([
    ["reactjs", "React"],
    ["k8s", "Kubernetes"],
    ["sklearn", "Scikit-learn"],
    ["powerbi", "Power BI"],
    ["Pyhton", "Python"],
    ["Javscript", "JavaScript"],
    ["postgress", "PostgreSQL"],
    ["tableu", "Tableau"],
    ["Amazon Web Services (AWS)", "Amazon Web Services (AWS)"],
  ])("%s -> %s", (raw, expected) => {
    const n = normalizeSkill(raw, catalog);
    expect(n.status).toBe("mapped");
    if (n.status === "mapped") expect(n.skillId).toBe(expected);
  });
  it("reports skills outside the catalog as unmapped", () => {
    expect(normalizeSkill("MATLAB", catalog).status).toBe("unmapped");
    const a = analyzeExtraction(extractFromForm({ skills: ["MATLAB", "py"], projects: [], certifications: [], internships: [], interests: [] }, catalog), catalog);
    expect(a.flags).toContain("unmapped:MATLAB");
    expect(state(a, "Python")).toBe("EVIDENCED");
  });
});

describe("empty profile", () => {
  it("still ranks every role with wide honest ranges and builds a path", () => {
    const a = analyze("");
    const ev = evaluateProfile(catalog, a.profile);
    expect(ev.ranked).toHaveLength(catalog.roles.length);
    for (const r of ev.ranked) {
      expect(r.fit.low).toBeLessThanOrEqual(r.fit.point);
      expect(r.fit.point).toBeLessThanOrEqual(r.fit.high);
      expect(r.fit.high - r.fit.low).toBeGreaterThan(0.5);
    }
    expect(ev.path.length).toBeGreaterThan(0);
    expect(a.completeness).toBe(0);
  });
});

describe("engine math", () => {
  it("noisy-OR combines evidence", () => {
    expect(noisyOr([0.5, 0.5])).toBeCloseTo(0.75);
    expect(noisyOr([0.9])).toBeCloseTo(0.9);
  });
  it("fit = 0.65 R + 0.20 P + 0.15 I", () => {
    const a = analyze("Skills: SQL, Excel, Statistics, Data Visualization");
    const f = roleFit(catalog.roles.find((r) => r.id === "Data Analyst")!, catalog, a.profile);
    expect(f.fit.point).toBeCloseTo(0.65 * f.required.point + 0.2 * f.preferred.point + 0.15 * f.interest.point, 2);
  });
  it("path respects prerequisites (topological order)", () => {
    const a = analyze("I am interested in machine learning.");
    const ranked = rankRoles(catalog, a.profile);
    const ml = ranked.find((r) => r.roleId === "Machine Learning Engineer")!;
    const steps = planPath({ gaps: computeGaps(ml, ranked, catalog), catalog, profile: a.profile, maxSteps: 20 });
    const pos = new Map(steps.map((s, i) => [s.skillId, i]));
    for (const s of steps) for (const p of catalog.skillById.get(s.skillId)!.prereqs) if (pos.has(p)) expect(pos.get(p)!).toBeLessThan(pos.get(s.skillId)!);
  });
  it("adapt: mastery, pace, bandit, difficulty", () => {
    expect(updateMastery(0, "COMPLETED")).toBeCloseTo(0.35);
    expect(updateMastery(0.5, "QUIZ_PASSED")).toBeCloseTo(0.75);
    expect(updateMastery(0.5, "QUIZ_FAILED")).toBeCloseTo(0.35);
    expect(updatePace(1, 30, 1).pace).toBeCloseTo(0.85);
    expect(banditUpdate({ alpha: 1, beta: 1 }, "COMPLETED", 5)).toEqual({ alpha: 2, beta: 1 });
    expect(banditUpdate({ alpha: 1, beta: 1 }, "SKIPPED")).toEqual({ alpha: 1, beta: 2 });
    expect(difficultyDecision({ skipsOnSkill: 2, quizFailed: false })).toBe("EASIER");
    expect(difficultyDecision({ skipsOnSkill: 0, quizFailed: false, ratio: 0.5, rating: 5 })).toBe("SKIP_AHEAD");
  });
  it("streak uses a freeze for one missed day, resets after more", () => {
    const s = { current: 5, best: 5, lastActiveDate: "2026-12-10", freezes: 1 };
    const r1 = applyActivity(s, "2026-12-12");
    expect(r1.streak.current).toBe(6);
    expect(r1.freezeDates).toEqual(["2026-12-11"]);
    const r2 = applyActivity(s, "2026-12-14");
    expect(r2.streak.current).toBe(1);
    expect(r2.comeback).toBe(true);
    expect(levelFor(0)).toBe(1);
    expect(levelFor(200)).toBe(3);
  });
  it("clarify and what-if work on a sparse profile", () => {
    const a = analyze("Skills: Python");
    expect(pickClarifyQuestions(catalog, a.profile).length).toBeGreaterThan(0);
    const res = catalog.resources.find((r) => r.skillId === "Statistics")!;
    const w = whatIf(catalog, a.profile, [res.id], ["Data Scientist"]);
    expect(w[0].after.point).toBeGreaterThan(w[0].before.point);
  });
});

describe("every seed student", () => {
  it("runs the full engine without throwing", () => {
    const { students, issues } = loadStudents();
    expect(students).toHaveLength(40);
    expect(issues.map((i) => i.reason).join(" ")).toMatch(/duplicate.*malformed|malformed.*duplicate/);
    for (const s of students) {
      const a = analyzeExtraction(extractFromForm(s, catalog), catalog, s.bio);
      const ev = evaluateProfile(catalog, a.profile);
      expect(ev.top.fit.low).toBeLessThanOrEqual(ev.top.fit.high);
    }
  });
});
