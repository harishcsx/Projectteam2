/**
 * Seed: loads data/*.csv, milestone catalog, demo users, CSV students (+ analysis),
 * and realistic history for student@demo.com. Safe to run twice (upserts).
 */
import { PrismaClient } from "@prisma/client";
import { loadAliases, loadResources, loadRoles, loadSkills, loadStudents, studentToText } from "../lib/data/csv";
import { MILESTONES } from "../lib/config/milestones";
import { FIT } from "../lib/config/weights";
import { hashPassword } from "../lib/auth/password";
import { analyzeAndSave } from "../lib/services/profileService";
import { invalidateCatalog } from "../lib/services/catalog";
import { seedDemoHistory } from "./seedDemo";
import { addDays, istDate } from "../lib/engine/progress";

const prisma = new PrismaClient();
const DEMO_PASSWORD = "demo1234";

function hash01(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

async function seedCatalog() {
  const skills = loadSkills();
  for (const s of skills) await prisma.skill.upsert({ where: { name: s.name }, create: { name: s.name, category: s.category }, update: { category: s.category } });
  const byName = new Map((await prisma.skill.findMany()).map((s) => [s.name, s.id]));
  const id = (n: string) => {
    const v = byName.get(n);
    if (!v) throw new Error(`Unknown skill in data: ${n}`);
    return v;
  };
  await prisma.skillPrerequisite.deleteMany();
  await prisma.skillPrerequisite.createMany({ data: skills.flatMap((s) => s.prerequisites.map((p) => ({ skillId: id(s.name), prereqSkillId: id(p) }))) });

  for (const a of loadAliases()) await prisma.skillAlias.upsert({ where: { alias: a.alias }, create: { alias: a.alias, skillId: id(a.skill) }, update: { skillId: id(a.skill) } });

  for (const r of loadRoles()) {
    const role = await prisma.jobRole.upsert({
      where: { title: r.title },
      create: { title: r.title, domain: r.domain, riasec: r.riasec, description: r.description },
      update: { domain: r.domain, riasec: r.riasec, description: r.description },
    });
    await prisma.roleSkill.deleteMany({ where: { roleId: role.id } });
    await prisma.roleSkill.createMany({
      data: [
        ...r.required.map((x) => ({ roleId: role.id, skillId: id(x.skill), kind: "REQUIRED" as const, level: x.level, importance: FIT.requiredImportance })),
        ...r.preferred.map((x) => ({ roleId: role.id, skillId: id(x.skill), kind: "PREFERRED" as const, level: x.level, importance: FIT.preferredImportance })),
      ],
    });
  }

  for (const r of loadResources()) {
    const skillId = id(r.skill);
    const res = await prisma.resource.upsert({
      where: { title_skillId: { title: r.title, skillId } },
      create: { title: r.title, provider: r.provider, skillId, level: r.level, type: r.type, hours: r.hours, cost: r.cost, url: r.url },
      update: { provider: r.provider, level: r.level, type: r.type, hours: r.hours, cost: r.cost, url: r.url },
    });
    // varied priors so the bandit ranking is visible from day one
    const alpha = 1 + Math.round(hash01(r.title) * 8);
    const beta = 1 + Math.round(hash01(r.title + "b") * 4);
    await prisma.resourceStats.upsert({ where: { resourceId: res.id }, create: { resourceId: res.id, alpha, beta }, update: { alpha, beta } });
  }

  for (const m of MILESTONES)
    await prisma.milestone.upsert({
      where: { code: m.code },
      create: { code: m.code, title: m.title, description: m.description, howTo: m.howTo, icon: m.icon, xp: m.xp, category: m.category },
      update: { title: m.title, description: m.description, howTo: m.howTo, icon: m.icon, xp: m.xp, category: m.category },
    });
  invalidateCatalog();
  console.log(`catalog: ${skills.length} skills, ${loadRoles().length} roles, ${loadResources().length} resources, ${MILESTONES.length} milestones`);
}

async function seedUsers() {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const demo = [
    { email: "mentor@demo.com", name: "Dr. Kavita Rao", role: "MENTOR" as const },
    { email: "admin@demo.com", name: "Admin", role: "ADMIN" as const },
  ];
  for (const u of demo) await prisma.user.upsert({ where: { email: u.email }, create: { ...u, passwordHash }, update: { name: u.name, role: u.role } });

  // Extra test account requested by the project owner (fake credentials, local testing only).
  const testHash = await hashPassword("123hx");
  await prisma.user.upsert({
    where: { email: "harish@gmail.com" },
    create: { email: "harish@gmail.com", name: "Harish", role: "STUDENT", passwordHash: testHash },
    update: { passwordHash: testHash },
  });

  const { students, issues } = loadStudents();
  for (const i of issues) console.warn(`  skipped ${i.file}:${i.line} (${i.id ?? "?"}): ${i.reason}`);
  let n = 0;
  for (const s of students) {
    const email = s.id === "S001" ? "student@demo.com" : s.email;
    const user = await prisma.user.upsert({ where: { email }, create: { email, name: s.name, role: "STUDENT", passwordHash }, update: { name: s.name } });
    // varied, deterministic activity so the mentor view shows a realistic cohort (demo user is overwritten later)
    const h = hash01(s.id);
    const away = Math.floor(h * 12); // days since last active
    const current = away <= 1 ? 1 + Math.floor(hash01(s.id + "c") * 9) : 0;
    const last = away >= 11 ? null : addDays(istDate(), -away);
    await prisma.streak.upsert({
      where: { userId: user.id },
      create: { userId: user.id, current, best: Math.max(current, Math.floor(h * 10)), lastActiveDate: last },
      update: { current, best: Math.max(current, Math.floor(h * 10)), lastActiveDate: last },
    });
    await analyzeAndSave(
      user.id,
      {
        form: {
          name: s.name,
          degree: s.degree,
          branch: s.branch,
          year: s.year,
          skills: s.skills,
          projects: s.projects,
          certifications: s.certifications,
          internships: s.internships,
          interests: s.interests,
          bio: s.bio,
        },
      },
      { allowLLM: false, db: prisma, externalId: s.id },
    );
    // keep the human-readable text too (used by batch eval and the onboarding "Just type" tab)
    await prisma.studentProfile.update({ where: { userId: user.id }, data: { rawText: studentToText(s) } });
    n++;
  }
  console.log(`students: ${n} loaded, ${issues.length} rows skipped and reported`);
}

async function main() {
  await seedCatalog();
  await seedUsers();
  await seedDemoHistory(prisma);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
