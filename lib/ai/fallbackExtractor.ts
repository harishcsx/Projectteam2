/**
 * Deterministic extractor used when Gemini is unavailable (and in seed/batch for reproducibility).
 * Alias dictionary + context rules: negation, internship, certification, project outcome, inference.
 */
import type { Catalog } from "@/lib/engine/types";
import { normalizeSkill, termIndex } from "@/lib/engine/normalize";
import type { Extraction, Mention, ProfileForm } from "./schema";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** short / English-colliding aliases only count in prose when written with a capital letter */
const CASE_SENSITIVE = new Set(["rest", "node", "ts", "tf", "dl", "py", "ui", "ux", "ml", "js", "llm", "aws", "nlp", "dsa", "express", "excel", "azure", "mongo", "genai", "cpp"]);

const NEGATION = /\b(never|not|no|don't|dont|do not|haven't|have not|zero|without)\b[^.;:!?]{0,40}$/i;
const OUTCOME = /(\d+\s*(%|users|students|classes|classrooms|registrations|problems|paying)|\bused by\b|\bdeployed\b|\baccuracy\b|\bauc\b|\btop \d+|\bin production\b|\btested with\b|\bpaying\b)/i;
const PROJECT_CTX = /\b(project|built|build|developed|created|made|app|application|system|dashboard|model|portal|website|bot|chatbot|tracker|suite|pipeline|store|game|prototype|redesign|recommender|analysis|forecasting)\b/i;
const CERT_CTX = /\b(certif\w*|nptel|az-900|security\+|istqb|specialist|professional certificate)\b/i;
const COURSE_CTX = /\b(course|tutorial|bootcamp|completed|mooc)\b/i;
const INTERN_CTX = /\b(intern|internship|trainee)\b/i;

/** keyword in a project/internship -> skills it implies (weak evidence) */
const INFER: [RegExp, string[]][] = [
  [/face recognition|opencv|computer vision/i, ["Python"]],
  [/dashboard/i, ["Data Visualization"]],
  [/website|portfolio|web app/i, ["HTML", "CSS"]],
  [/\bapi\b/i, ["REST APIs"]],
  [/chatbot|\brag\b/i, ["Natural Language Processing"]],
  [/predict|forecast|classifier|recommender|regression|prediction/i, ["Machine Learning"]],
  [/recogni[sz]er|image classifier|bert/i, ["Deep Learning"]],
  [/survey|statistical|analysis/i, ["Statistics"]],
  [/leetcode|competitive|ctf\b/i, ["Problem Solving"]],
  [/leetcode|competitive programm/i, ["Data Structures and Algorithms"]],
  [/\bteam\b/i, ["Teamwork"]],
  [/present|storytelling|demo\b/i, ["Communication"]],
  [/capture-the-flag|\bctf\b|wireshark/i, ["Network Security", "Computer Networking"]],
  [/pipeline/i, ["CI/CD"]],
  [/user interviews|personas|tested with \d+/i, ["UX Research"]],
  [/prototype|redesign/i, ["UI Design"]],
  [/test suite|regression suite|end-to-end test/i, ["Software Testing"]],
  [/\b(app|system|portal|tracker|game|store|shortener|backend)\b/i, ["Programming Fundamentals"]],
  [/raspberry pi|network monitor/i, ["Linux", "Computer Networking"]],
  [/sensor data|cnc/i, ["Pandas"]],
];
/** certification names -> skills they certify (strong evidence) */
const CERTS: [RegExp, string[]][] = [
  [/google data analytics/i, ["Data Visualization", "SQL", "Microsoft Excel"]],
  [/google ux design/i, ["UX Research", "UI Design", "Figma", "Wireframing"]],
  [/cisco networking/i, ["Computer Networking"]],
  [/comptia security\+/i, ["Network Security"]],
  [/istqb/i, ["Software Testing"]],
  [/meta front-end/i, ["React", "JavaScript", "HTML", "CSS"]],
  [/ibm data science/i, ["Python", "Pandas", "SQL"]],
  [/aws certified cloud practitioner/i, ["Amazon Web Services (AWS)"]],
  [/az-900|azure fundamentals/i, ["Microsoft Azure"]],
  [/joy of computing/i, ["Programming Fundamentals"]],
  [/generative ai with llms/i, ["Large Language Models"]],
];
/** internship role words -> core skills */
const INTERNS: [RegExp, string[]][] = [
  [/backend/i, ["REST APIs", "Programming Fundamentals"]],
  [/data science/i, ["Python", "Machine Learning"]],
  [/devops/i, ["CI/CD", "Linux"]],
  [/ui design|ux/i, ["UI Design"]],
  [/\bqa\b|test/i, ["Software Testing"]],
  [/\bsoc\b|security/i, ["Network Security"]],
  [/\bml\b|machine learning/i, ["Machine Learning"]],
  [/full stack/i, ["JavaScript", "React"]],
  [/\bdata intern/i, ["SQL"]],
  [/\bai intern/i, ["Python", "Large Language Models"]],
  [/\bsde\b|software/i, ["Programming Fundamentals", "Data Structures and Algorithms"]],
];

type Ctx = "skills" | "project" | "certification" | "internship" | "bio";

function typeFor(ctx: Ctx, clause: string): Mention["evidenceType"] {
  if (ctx === "internship" || INTERN_CTX.test(clause)) return "INTERNSHIP";
  if (ctx === "certification" || CERT_CTX.test(clause)) return "CERTIFICATION";
  if ((ctx === "project" || PROJECT_CTX.test(clause)) && OUTCOME.test(clause)) return "PROJECT_OUTCOME";
  if (COURSE_CTX.test(clause)) return "COURSE_COMPLETED";
  return "LISTED_SKILL";
}

/** Find explicit skill mentions in prose. */
export function scanText(text: string, ctx: Ctx, catalog: Catalog): Mention[] {
  const out: Mention[] = [];
  const terms = [...termIndex(catalog).entries()].sort((a, b) => b[0].length - a[0].length);
  const clauses = text.split(/(?<=[.;!?\n])\s+|\s+(?:but|though|however)\s+/i).filter((c) => c.trim());
  for (const clause of clauses) {
    const taken: [number, number][] = [];
    for (const [term, id] of terms) {
      const re = new RegExp(`(^|[^a-z0-9+#])(${esc(term)})(s)?(?=$|[^a-z0-9+#])`, "gi");
      let m: RegExpExecArray | null;
      while ((m = re.exec(clause))) {
        const start = m.index + m[1].length;
        const end = start + m[2].length;
        if (taken.some(([a, b]) => start < b && end > a)) continue;
        const written = m[2];
        if (CASE_SENSITIVE.has(term) && written === written.toLowerCase() && ctx === "bio") continue;
        taken.push([start, end]);
        const before = clause.slice(0, start);
        const negated = NEGATION.test(before) && !/\b(not only|no doubt)\b/i.test(before);
        out.push({ raw: catalog.skillById.get(id)?.name ?? written, evidenceType: typeFor(ctx, clause), negated, sourceText: clause.trim().slice(0, 400) });
      }
    }
  }
  return out;
}

function infer(text: string, rules: [RegExp, string[]][], type: Mention["evidenceType"], already: Set<string>): Mention[] {
  const out: Mention[] = [];
  for (const [re, skills] of rules)
    if (re.test(text)) for (const s of skills) if (!already.has(s.toLowerCase())) out.push({ raw: s, evidenceType: type, negated: false, sourceText: text.slice(0, 400) });
  return out;
}

const splitList = (s: string) => s.split(/[;,\n]|\band\b/).map((x) => x.trim()).filter(Boolean);

/** Structured form -> extraction. */
export function extractFromForm(form: ProfileForm, catalog: Catalog): Extraction {
  const mentions: Mention[] = [];
  for (const s of form.skills.flatMap(splitList)) mentions.push({ raw: s, evidenceType: "LISTED_SKILL", negated: false, sourceText: `Skills list: ${s}` });
  for (const p of form.projects) {
    const named = scanText(p, "project", catalog).map((m) => ({ ...m, evidenceType: OUTCOME.test(p) ? ("PROJECT_OUTCOME" as const) : ("LISTED_SKILL" as const) }));
    mentions.push(...named, ...infer(p, INFER, "INFERRED_FROM_PROJECT", new Set(named.map((n) => n.raw.toLowerCase()))));
  }
  for (const c of form.certifications) {
    const named = scanText(c, "certification", catalog).map((m) => ({ ...m, evidenceType: "CERTIFICATION" as const }));
    mentions.push(...named, ...infer(c, CERTS, "CERTIFICATION", new Set(named.map((n) => n.raw.toLowerCase()))));
  }
  for (const i of form.internships) {
    const named = scanText(i, "internship", catalog).map((m) => ({ ...m, evidenceType: "INTERNSHIP" as const }));
    mentions.push(...named, ...infer(i, INTERNS, "INTERNSHIP", new Set(named.map((n) => n.raw.toLowerCase()))));
  }
  if (form.bio) mentions.push(...extractFromText(form.bio, catalog).mentions);
  return {
    degree: form.degree ?? null,
    branch: form.branch ?? null,
    year: form.year ?? null,
    interests: form.interests,
    projects: form.projects,
    certifications: form.certifications,
    internships: form.internships,
    mentions,
  };
}

const DEGREES = ["BTech", "B.Tech", "BE", "BCA", "MCA", "BSc", "B.Sc", "MTech", "MSc"];
const BRANCHES = ["CSE", "Computer Science", "IT", "ECE", "EEE", "Mechanical", "Civil", "Computer Applications", "Electronics", "Electrical"];

/** Free text / pasted resume -> extraction. */
export function extractFromText(text: string, catalog: Catalog): Extraction {
  const lines = text.split(/\n+/);
  const projects: string[] = [];
  const certifications: string[] = [];
  const internships: string[] = [];
  const interests: string[] = [];
  const mentions: Mention[] = [];
  for (const line of lines) {
    const m = /^\s*(skills?|projects?|certifications?|certificates?|internships?|experience|interests?)\s*:\s*(.*)$/i.exec(line);
    if (!m) {
      const found = scanText(line, "bio", catalog);
      mentions.push(...found);
      if (PROJECT_CTX.test(line) && /\b(built|developed|created|made)\b/i.test(line)) {
        projects.push(line.trim());
        mentions.push(...infer(line, INFER, "INFERRED_FROM_PROJECT", new Set(found.map((f) => f.raw.toLowerCase()))));
      }
      if (INTERN_CTX.test(line)) internships.push(line.trim());
      if (CERT_CTX.test(line)) {
        certifications.push(line.trim());
        mentions.push(...infer(line, CERTS, "CERTIFICATION", new Set(found.map((f) => f.raw.toLowerCase()))));
      }
      continue;
    }
    const key = m[1].toLowerCase();
    const body = m[2].replace(/\.$/, "");
    if (key.startsWith("skill")) {
      for (const s of body.split(/[;,]/).map((x) => x.trim()).filter(Boolean))
        mentions.push({ raw: s, evidenceType: "LISTED_SKILL", negated: false, sourceText: `Skills: ${s}` });
    } else if (key.startsWith("interest")) interests.push(...body.split(/[;,]/).map((x) => x.trim()).filter(Boolean));
    else {
      const items = body.split(/;\s*/).map((x) => x.trim()).filter(Boolean);
      const form = { skills: [], projects: [] as string[], certifications: [] as string[], internships: [] as string[], interests: [] };
      if (key.startsWith("project")) form.projects = items;
      else if (key.startsWith("cert")) form.certifications = items;
      else form.internships = items;
      const ex = extractFromForm(form, catalog);
      mentions.push(...ex.mentions);
      projects.push(...form.projects);
      certifications.push(...form.certifications);
      internships.push(...form.internships);
    }
  }
  const degree = DEGREES.find((d) => new RegExp(`\\b${esc(d)}\\b`, "i").test(text)) ?? null;
  const branch = BRANCHES.find((b) => new RegExp(`\\b${esc(b)}\\b`).test(text)) ?? null;
  const ym = /\b(first|second|third|fourth|final|1st|2nd|3rd|4th)[- ]year\b/i.exec(text);
  const yearMap: Record<string, number> = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, final: 4 };
  return {
    degree: degree?.replace(/\./g, "") ?? null,
    branch,
    year: ym ? yearMap[ym[1].toLowerCase()] : null,
    interests,
    projects,
    certifications,
    internships,
    mentions,
  };
}

