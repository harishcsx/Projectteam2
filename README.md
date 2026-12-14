# SkillScope

**AI student skill and career intelligence.** SkillScope reads a student's profile (free text or a form), compares it with real job-role requirements, recommends roles with evidence, finds gaps, and builds a prioritised learning path as a skill tree that adapts as the student learns.

> Core principle: **missing information is not proof that a student lacks a skill.** Only an explicit statement ("never used Python") creates a true gap. Every score is shown as a range.

## Quick start

```bash
cp .env.example .env        # fill DATABASE_URL, DIRECT_URL, JWT_SECRET (16+ chars)
npm install
npx prisma migrate dev
npx prisma db seed
npm run dev                 # http://localhost:3000
```

Demo logins (password `demo1234`): `student@demo.com`, `mentor@demo.com`, `admin@demo.com`. The login page has one-click buttons for each.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | vitest unit tests (negation, synonyms/typos, empty profile, fit formula, topo order, adapt and streak rules, all 40 students) |
| `npx tsx scripts/batch-eval.ts` | runs the engine over every student in `data/students.csv`; needs no DB and no API keys |
| `npm run build` | production build |

The app works **without `GEMINI_API_KEY`**, using the deterministic extractor and a built-in quiz bank, and **without Cloudinary**, where the upload buttons explain that uploads are off.

### Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string (used by the app) |
| `DIRECT_URL` | Neon direct connection string (used by migrations) |
| `JWT_SECRET` | HS256 signing secret, at least 16 characters |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | optional; Google AI Studio key, model defaults to `gemini-2.5-flash` |
| `CLOUDINARY_*` | optional; signed avatar / resume PDF uploads |

## Architecture

```mermaid
flowchart LR
  subgraph Client["Next.js pages (app/app/*)"]
    UI[Cockpit · Role · Tree · Path · Progress · Mentor · Batch]
  end
  subgraph API["Route handlers (app/api/*) — thin: zod validate → service"]
    R[auth · profile · clarify · match · gaps · tree · path · events · whatif · progress · cohort · batch]
  end
  subgraph Services["lib/services — DB orchestration"]
    PS[profileService] --> CAT[catalog cache]
    MS[matchService]
    PTS[pathService]
    AS[adaptService]
    PGS[progressService]
    CS[cohortService]
  end
  subgraph Engine["lib/engine — pure TypeScript, no I/O"]
    N[normalize] --> EV[evidence noisy-OR] --> M[match ranges]
    M --> G[gaps] --> P[path planner]
    T[tree DAG + dagre]
    CL[clarify VOI]
    W[what-if]
    AD[adapt BKT · pace · bandit]
    PR[progress streak · XP · milestones]
  end
  subgraph AI["lib/ai — extract & rephrase only"]
    GEM[Gemini structured JSON + zod] -.fallback.-> FB[alias-dictionary extractor]
  end
  UI --> R --> Services
  Services --> Engine
  PS --> AI
  Services --> DB[(Neon Postgres via Prisma)]
  CFG[lib/config/weights.ts — every tunable number] --> Engine
```

- **The LLM never produces numbers.** It only extracts skill mentions (with an evidence type and a negation flag), and those are validated by zod. Weights, scores, gaps, tree states and paths all come from `lib/engine`.
- `lib/engine` is pure and deterministic, so the same code runs in API routes, the seed, `scripts/batch-eval.ts` and the tests.
- All tunable numbers live in `lib/config/weights.ts`. The milestone catalog is in `lib/config/milestones.ts`.

### Engine in one paragraph each

- **Evidence → confidence.** Evidence weights are internship 0.9, certification 0.9, project with outcome 0.85, completed course 0.7, listed skill 0.5, inferred from a project 0.4, in-app step 0.8, quiz passed 0.9. Confidence is `1 − Π(1 − wᵢ)`. Skill states are EVIDENCED, INFERRED, UNKNOWN and STATED_ABSENT.
- **Role fit.** For each role skill:
  - evidenced: `conf × min(1, level/req)`
  - bridge from an adjacent prerequisite or dependent skill: `0.6 × conf`
  - unknown: low 0, point 0.3, high 1
  - stated absent: 0

  Then `Fit = 0.65·Required + 0.20·Preferred + 0.15·Interest`, each part an importance-weighted average, returned as `{low, point, high}` with a per-skill breakdown and evidence ids.
- **Gaps.** There are four states: STATED_ABSENT, NOT_SHOWN_YET, BELOW_LEVEL and BRIDGEABLE. `priority = importance × (1 − coverage) × (1 + 0.5 × rolesSharingGap) / √hours`.
- **Tree and path.**
  - The tree is a DAG of the role's skills plus their ancestors. Node states are MASTERED, IN_PROGRESS, AVAILABLE, LOCKED and UNKNOWN (dashed), and the layout is dagre top-to-bottom.
  - The planner sorts the gap skills (and any missing prerequisites) topologically, then picks the highest-priority schedulable skill each step.
  - Each step gets a resource at the current level + 1, ranked by bandit effectiveness, then by hours. A skill whose level is already enough but whose proof is thin gets a 5-question quiz instead.
- **Clarify.** For each unknown skill in the top roles, the engine re-ranks the roles with the skill present and with it absent. It asks about the 3 skills that move the ranking the most.
- **Self-learning (`adapt.ts`).**
  - Mastery update (BKT-lite): `m + (1−m)·0.35` on completion, `·0.5` on a quiz pass, `m·0.7` on a quiz fail.
  - Pace factor: EMA (α 0.3) of actual time over estimated time. It scales every estimate.
  - Difficulty: 2 skips or a failed quiz switch the skill to an easier level. A fast finish rated 4 or more starts the next step one level higher.
  - Global Beta(α, β) bandit per resource, so resources that work for students rise for everyone.
  - Every event re-plans the path, bumps its version, and records a "what changed and why" list.
- **Progress (`progress.ts`).**
  - Days use Asia/Kolkata time. A missed day uses a freeze automatically, and a 7-day run earns +1 freeze (max 2).
  - XP: a step is worth `round(hours×10)` (min 10), a quiz 25 and proof 15. `level = floor(√(xp/50)) + 1`.
  - Also: weekly goal ring, 12-week heatmap, 14 milestones, and the goal-gradient "next milestone".

## Data sources

- **Skills.** 57 skills named after industry-standard terms (aligned with Lightcast Open Skills and O*NET technology skills), with a prerequisite DAG (`data/skills.csv`) and aliases (`data/skill_aliases.csv`).
- **Roles.** 12 job roles with required and preferred skill levels and RIASEC codes (`data/job_roles.csv`).
- **Resources.** 42 real public learning resources with their URLs exactly as given in the spec. No URL was invented. On top of those:
  - 24 in-app PROJECT resources, one for each skill without a listed resource (no URL)
  - 28 QUIZ resources, one per skill in any role's required list. Gemini generates the 5 MCQs at runtime; otherwise a static bank is used.
- **Students.** 40 synthetic students (`data/students.csv`). This is the only invented data. Deliberate edge cases:
  - free-text-only bio (S006), typos (S011), negation (S006, S014, S035)
  - near-empty profiles (S008, S032), conflicting interests vs skills (S022)
  - great projects with an empty skills column (S016), non-CS branches (S007, S014, S024, S029, S038)
  - a duplicate ID and a malformed row. The loader skips and reports both.

## Assumptions and decisions

- The Prisma model for job roles is called `JobRole`, because `Role` is the user-role enum (STUDENT, MENTOR, ADMIN).
- `Evidence.origin` separates profile-derived evidence (replaced when the profile is re-analysed) from in-app evidence (steps, quizzes, clarify answers and added proof, which is kept).
- `LearningPath.history` stores the "what changed and why" log, and `LearningPath.tuning` keeps difficulty adjustments and skipped resources across re-plans.
- A listed skill (confidence 0.5) counts as EVIDENCED. Weaker signals (inferred from a project) are INFERRED and never score below "unknown".
- When Gemini is used, its mentions are merged with the deterministic extractor's, so a model omission never loses explicit evidence.
- The cookie is `secure` in production. In local `http://` development the flag is off so login works.
- Quiz answers are graded in the browser (pass = 3/5). It is a learning aid, not an exam.
- A resume PDF upload is stored as a URL only. For extraction, students paste resume text into "Just type".
- The demo student's history is generated through the real event pipeline, then dated over the last 14 days. It ends **yesterday** with a 6-day streak, so completing a step during a demo reaches 7 days and unlocks *Week Warrior* with confetti. The other already-met milestones unlock in the same celebration.
- Mentor nudges flag students inactive for 3 or more days. Seeded CSV students get varied deterministic activity.
- Milestones are evaluated after events, after profile saves and after clarify answers, not on page reads.

## Demo script (5 minutes)

1. **Landing → Log in → Student.** The cockpit opens with strengths first: "You're 78–97% of the way to Backend Developer". It also shows a 6-day streak (0 freezes left), Level 3 and the next milestone.
2. **See evidence and gaps.** The role page shows four bars and the gaps grouped by state. Click any skill for the evidence drawer: source text, type and weight.
3. **Skill tree.** Mastered skills are teal, ready skills amber, locked skills are dimmed, and unknown skills are dashed. Click a node for its evidence and resources.
4. **Learning path.** The in-progress *Data Modeling* step → **Complete** → enter fewer minutes than estimated and 5 stars. The toast shows:
   - mastery change
   - new pace factor (all estimates update)
   - skip-ahead on the next step
   - the resource's effectiveness rising for all students
   - *System Design* unlocked

   Confetti follows (Week Warrior plus the other milestones met). The streak goes to 7 and a freeze is earned. Path history shows the new version.
5. **What-if.** Tick upcoming steps and watch the fit ring move.
6. **Quick check** on SQL: fail it and an easier resource is inserted; pass it and SQL is proven.
7. **Onboarding** (sign up a new user) → "Just type" → *Use a sample*. The sample contains "never used Python", so Python becomes a true gap. Then come 3 value-of-information questions, the RIASEC quiz, and a fresh cockpit.
8. **Log in as mentor.** The cohort gap heatmap shows skills × roles, the most-needed resources, and who needs a nudge.
9. **Log in as admin → Batch eval → Run.** It shows 40 students with 0 errors, flags (unmapped, typo, ambiguous, sparse), the skipped CSV rows, and charts.

## Project layout

```
app/                 pages + app/api route handlers
lib/auth/            jwt.ts, password.ts, session.ts
lib/ai/              gemini.ts, extractor.ts, fallbackExtractor.ts, explainer.ts, quiz.ts, schema.ts
lib/engine/          normalize, evidence, match, gaps, tree, path, clarify, adapt, whatif, progress, profile, evaluate
lib/services/        catalog, profile, match, tree, path, adapt, progress, cohort
lib/config/          weights.ts, milestones.ts, interests.ts
lib/data/            CSV loaders (seed + batch eval)
prisma/              schema.prisma, migrations, seed.ts, seedDemo.ts
data/                skills, aliases, roles, resources, students CSVs
scripts/batch-eval.ts
tests/engine.test.ts
```
