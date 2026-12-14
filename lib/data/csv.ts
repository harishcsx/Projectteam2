/**
 * CSV loaders shared by prisma/seed.ts and scripts/batch-eval.ts.
 * Loaders never throw on bad rows: they skip and report them in `issues`.
 */
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";

export const DATA_DIR = path.join(process.cwd(), "data");

export type LoadIssue = { file: string; line: number; id?: string; reason: string };

const list = (v: string | undefined) =>
  (v ?? "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

function readRecords(file: string): { header: string[]; rows: { line: number; cells: string[] }[] } {
  const text = fs.readFileSync(path.join(DATA_DIR, file), "utf8");
  const recs = parse(text, { relax_column_count: true, skip_empty_lines: true, info: true, trim: true }) as unknown as {
    record: string[];
    info: { lines: number };
  }[];
  const [head, ...rest] = recs;
  return { header: head.record, rows: rest.map((r) => ({ line: r.info.lines, cells: r.record })) };
}

export type SkillRow = { name: string; category: string; prerequisites: string[] };
export function loadSkills(): SkillRow[] {
  return readRecords("skills.csv").rows.map(({ cells }) => ({ name: cells[0], category: cells[1], prerequisites: list(cells[2]) }));
}

export function loadAliases(): { alias: string; skill: string }[] {
  return readRecords("skill_aliases.csv").rows.map(({ cells }) => ({ alias: cells[0].toLowerCase(), skill: cells[1] }));
}

export type RoleRow = {
  title: string;
  domain: string;
  required: { skill: string; level: number }[];
  preferred: { skill: string; level: number }[];
  riasec: string;
  description: string;
};
const skillLevels = (v: string) =>
  list(v).map((x) => {
    const i = x.lastIndexOf(":");
    return { skill: x.slice(0, i).trim(), level: Number(x.slice(i + 1)) || 1 };
  });
export function loadRoles(): RoleRow[] {
  return readRecords("job_roles.csv").rows.map(({ cells }) => ({
    title: cells[0],
    domain: cells[1],
    required: skillLevels(cells[2]),
    preferred: skillLevels(cells[3]),
    riasec: cells[4],
    description: cells[5] ?? "",
  }));
}

export type ResourceRow = {
  title: string;
  provider: string;
  skill: string;
  level: number;
  type: "COURSE" | "PROJECT" | "VIDEO" | "QUIZ";
  hours: number;
  cost: string;
  url: string | null;
};
export function loadResources(): ResourceRow[] {
  return readRecords("learning_resources.csv").rows.map(({ cells }) => ({
    title: cells[0],
    provider: cells[1],
    skill: cells[2],
    level: Number(cells[3]),
    type: cells[4] as ResourceRow["type"],
    hours: Number(cells[5]),
    cost: cells[6],
    url: cells[7] ? cells[7] : null,
  }));
}

export type StudentRow = {
  id: string;
  name: string;
  email: string;
  degree: string;
  branch: string;
  year: number;
  skills: string[];
  projects: string[];
  certifications: string[];
  internships: string[];
  interests: string[];
  bio: string;
};

export function loadStudents(): { students: StudentRow[]; issues: LoadIssue[] } {
  const { header, rows } = readRecords("students.csv");
  const issues: LoadIssue[] = [];
  const seen = new Set<string>();
  const students: StudentRow[] = [];
  for (const { line, cells } of rows) {
    const id = cells[0];
    if (cells.length !== header.length) {
      issues.push({ file: "students.csv", line, id, reason: `malformed row: expected ${header.length} columns, got ${cells.length}` });
      continue;
    }
    const year = Number(cells[5]);
    if (!Number.isInteger(year) || year < 1 || year > 5) {
      issues.push({ file: "students.csv", line, id, reason: `malformed row: invalid year "${cells[5]}"` });
      continue;
    }
    if (!id || seen.has(id)) {
      issues.push({ file: "students.csv", line, id, reason: `duplicate id ${id}, row skipped` });
      continue;
    }
    seen.add(id);
    students.push({
      id,
      name: cells[1],
      email: cells[2].toLowerCase(),
      degree: cells[3],
      branch: cells[4],
      year,
      skills: list(cells[6]),
      projects: list(cells[7]),
      certifications: list(cells[8]),
      internships: list(cells[9]),
      interests: list(cells[10]),
      bio: cells[11] ?? "",
    });
  }
  return { students, issues };
}

/** Render a CSV student as the free text a student would type, used as rawText. */
export function studentToText(s: StudentRow): string {
  const parts: string[] = [];
  if (s.bio) parts.push(s.bio);
  if (s.skills.length) parts.push(`Skills: ${s.skills.join(", ")}.`);
  if (s.projects.length) parts.push(`Projects: ${s.projects.join("; ")}.`);
  if (s.certifications.length) parts.push(`Certifications: ${s.certifications.join("; ")}.`);
  if (s.internships.length) parts.push(`Internships: ${s.internships.join("; ")}.`);
  if (s.interests.length) parts.push(`Interests: ${s.interests.join(", ")}.`);
  return parts.join("\n");
}
