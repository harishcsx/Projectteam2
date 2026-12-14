/**
 * Runs the full engine over every student in data/students.csv and prints a report.
 * Usage: npx tsx scripts/batch-eval.ts
 * Needs no database and no API keys (deterministic fallback extractor).
 */
import { loadStudents } from "../lib/data/csv";
import { catalogFromCsv } from "../lib/data/catalogFromCsv";
import { extractFromForm } from "../lib/ai/fallbackExtractor";
import { analyzeExtraction } from "../lib/engine/profile";
import { evaluateProfile } from "../lib/engine/evaluate";

const pct = (x: number) => `${Math.round(x * 100)}`.padStart(3);
const catalog = catalogFromCsv();
const { students, issues } = loadStudents();

console.log(`\nSkillScope batch evaluation: ${students.length} students, ${catalog.roles.length} roles, ${catalog.skills.length} skills\n`);
for (const i of issues) console.log(`  ⚠ skipped ${i.file}:${i.line} (${i.id ?? "?"}) - ${i.reason}`);
console.log("");
console.log(["ID  ", "Name".padEnd(20), "Comp", "Top role".padEnd(30), "Fit (low/pt/high)", "Path", "Flags"].join(" | "));
console.log("-".repeat(130));

let failures = 0;
const roleCounts = new Map<string, number>();
for (const s of students) {
  try {
    const ex = extractFromForm({ ...s, name: s.name }, catalog);
    const a = analyzeExtraction(ex, catalog, s.bio);
    const ev = evaluateProfile(catalog, a.profile);
    roleCounts.set(ev.top.title, (roleCounts.get(ev.top.title) ?? 0) + 1);
    const flags = [...a.flags];
    if (ev.ambiguous) flags.push("ambiguous-top-role");
    if (a.completeness < 30) flags.push("sparse-profile");
    console.log(
      [
        s.id,
        s.name.slice(0, 20).padEnd(20),
        String(a.completeness).padStart(4),
        ev.top.title.padEnd(30),
        `${pct(ev.top.fit.low)}/${pct(ev.top.fit.point)}/${pct(ev.top.fit.high)}`.padEnd(17),
        String(ev.path.length).padStart(4),
        flags.join(", ").slice(0, 60),
      ].join(" | "),
    );
  } catch (e) {
    failures++;
    console.log(`${s.id} | ERROR ${(e as Error).message}`);
  }
}
console.log("\nTop-role distribution:");
[...roleCounts.entries()].sort((a, b) => b[1] - a[1]).forEach(([r, n]) => console.log(`  ${r.padEnd(32)} ${"█".repeat(n)} ${n}`));
console.log(`\n${students.length - failures}/${students.length} students evaluated without errors; ${issues.length} malformed/duplicate rows reported.`);
if (failures) process.exit(1);
