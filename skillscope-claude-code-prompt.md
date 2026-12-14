# Claude Code prompt: SkillScope (AI Student Skill and Career Intelligence)

Copy everything below the line into Claude Code, in an empty folder.

---

You are building a complete, working hackathon project in ONE HOUR. Work autonomously, do not stop to ask questions, make sensible decisions and note them in README "Assumptions". Prioritise a working end-to-end demo over polish. Commit to git after every phase.

## Product

**SkillScope**: a web app that understands a student's profile (structured form OR free text), compares it with job role requirements, recommends roles with evidence, finds gaps, and builds a prioritised, self-adjusting learning path as a skill tree. Core principle: **missing information is NOT proof a student lacks a skill.**

Judging criteria: UI design, uniqueness, scalability, modularity, clean architecture. Every feature must work on every student in the seed CSV.

## Tech stack (fixed)

- **Next.js 14+ App Router, TypeScript**, full-stack in one repo (route handlers under `app/api`)
- **Prisma ORM + Neon Postgres** (`DATABASE_URL` pooled, `DIRECT_URL` direct for migrations)
- **JWT auth**: `bcryptjs` for password hashing, `jose` for signing JWTs (HS256, 7-day expiry), token stored in an httpOnly, secure, sameSite=lax cookie. `middleware.ts` protects `/app/*` and `/api/*` except `/api/auth/*`. Roles: `STUDENT`, `MENTOR`, `ADMIN`.
- **AI**: Google AI Studio Gemini via `@google/genai`. Model from env `GEMINI_MODEL` (default `gemini-2.5-flash`). Use structured JSON output (responseSchema) and validate every response with **zod**. If the call fails or no key exists, fall back to a deterministic alias-dictionary extractor so the app never breaks.
- **Cloudinary**: only for profile avatar and optional resume PDF upload (signed upload via API route). Feature must degrade gracefully if Cloudinary env vars are missing.
- **UI**: Tailwind + shadcn/ui, Framer Motion, Recharts, **React Flow (`@xyflow/react`) + `dagre`** for the skill tree, lucide-react icons.
- Dark theme: background `#0F172A`, surface `#1E293B`, accent teal `#14B8A6`, amber `#F59E0B` (bridgeable), coral `#FB7185` (stated absent only). No red anywhere. Fonts: Inter (body), Space Grotesk (headings, numbers).

Create `.env.example`:
```
DATABASE_URL=
DIRECT_URL=
JWT_SECRET=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

## Architecture (keep modular)

```
app/                      pages + app/api route handlers (thin: validate, call services)
lib/auth/                 jwt.ts, password.ts, session.ts (getCurrentUser)
lib/ai/                   gemini.ts (client + retry + cache), extractor.ts, explainer.ts, fallbackExtractor.ts
lib/engine/               PURE TypeScript, no I/O, fully unit-testable:
  normalize.ts            alias -> fuzzy (fastest-levenshtein) -> unmapped
  evidence.ts             evidence weights + noisy-OR confidence
  match.ts                role fit with low/point/high range
  gaps.ts                 4 gap states + priority score
  tree.ts                 skill DAG, topological order, node unlock states
  path.ts                 learning path planner
  clarify.ts              value-of-information question picker
  adapt.ts                self-learning + adjustment logic
  whatif.ts               simulate completing resources
lib/services/             DB orchestration (profileService, matchService, pathService, adaptService)
lib/config/weights.ts     all tunable numbers in one place
prisma/schema.prisma, prisma/seed.ts
data/*.csv                synthetic data
scripts/batch-eval.ts     runs engine over every student, prints report
```
The LLM only extracts and rephrases. **All scores, gaps and paths come from `lib/engine`** (deterministic, explainable). The LLM never produces numbers.

## Prisma models (adjust names as needed)

User(id, email unique, passwordHash, name, role, avatarUrl, createdAt)
StudentProfile(id, userId unique, degree, branch, year, bio, interests String[], rawText, completeness Int, paceFactor Float default 1.0)
Skill(id, name unique, category, description)
SkillAlias(id, alias unique, skillId)
SkillPrerequisite(skillId, prereqSkillId, @@id) — the interdependency DAG
Role(id, title, domain, description, riasec)
RoleSkill(roleId, skillId, kind REQUIRED|PREFERRED, level 1-4, importance Float)
Resource(id, title, provider, skillId, level 1-4, type COURSE|PROJECT|VIDEO|QUIZ, hours Float, cost, url)
ResourceStats(resourceId unique, alpha Float default 1, beta Float default 1, avgActualHours Float?)
UserSkill(userId, skillId, state EVIDENCED|INFERRED|UNKNOWN|STATED_ABSENT, level Int, confidence Float, mastery Float, updatedAt)
Evidence(id, userId, skillId, type, sourceText, weight Float, createdAt)
LearningPath(id, userId, roleId, createdAt, version Int)
PathStep(id, pathId, skillId, resourceId, order Int, status LOCKED|AVAILABLE|IN_PROGRESS|DONE|SKIPPED, ifThenPlan String?, startedAt, completedAt, actualMinutes Int?, selfRating Int?)
TaskEvent(id, userId, stepId, kind STARTED|COMPLETED|SKIPPED|QUIZ_PASSED|QUIZ_FAILED, payload Json, createdAt)
Streak(userId unique, current Int, best Int, lastActiveDate String "YYYY-MM-DD", freezes Int default 1, weeklyGoalMinutes Int default 180)
DailyActivity(userId, date String, xp Int, minutes Int, actions Int, @@id([userId, date]))
Milestone(id, code unique, title, description, icon, xp Int, category STREAK|SKILL|ROLE|EVIDENCE|PATH)
UserMilestone(userId, milestoneId, achievedAt, seen Boolean default false, @@id)
Add to User: xp Int default 0, level Int default 1

## Seed data: real skills, real roles, real resources (create first, in `data/`)

Use the REAL data below. Skill names follow industry-standard naming (as in Lightcast Open Skills and O*NET technology skills). **Never invent URLs**: use only the URLs listed here; if a resource has no URL, leave it empty. Students are the only synthetic part.

### `skills.csv` (name, category, prerequisites as `;` list). This is the interdependency DAG:

```
Programming Fundamentals,Foundations,
Python,Programming,Programming Fundamentals
Java,Programming,Programming Fundamentals
C++,Programming,Programming Fundamentals
Data Structures and Algorithms,Foundations,Programming Fundamentals
Git,Tools,
Linux,Tools,
HTML,Web,
CSS,Web,HTML
JavaScript,Web,Programming Fundamentals;HTML
TypeScript,Web,JavaScript
React,Web,JavaScript;CSS
Next.js,Web,React;TypeScript
Node.js,Backend,JavaScript
Express.js,Backend,Node.js
REST APIs,Backend,Programming Fundamentals
FastAPI,Backend,Python;REST APIs
Django,Backend,Python;REST APIs
Spring Boot,Backend,Java;REST APIs
SQL,Data,
PostgreSQL,Data,SQL
MongoDB,Data,
Data Modeling,Data,SQL
System Design,Backend,REST APIs;Data Modeling
Docker,DevOps,Linux
Kubernetes,DevOps,Docker
CI/CD,DevOps,Git
Amazon Web Services (AWS),Cloud,Linux
Microsoft Azure,Cloud,Linux
Microsoft Excel,Data,
Statistics,Data,
Pandas,Data,Python
NumPy,Data,Python
Data Visualization,Data,Statistics
Tableau,Data,Data Visualization
Power BI,Data,Data Visualization
Machine Learning,AI,Python;Statistics;Pandas;NumPy
Scikit-learn,AI,Machine Learning
Deep Learning,AI,Machine Learning
PyTorch,AI,Deep Learning
TensorFlow,AI,Deep Learning
Natural Language Processing,AI,Deep Learning
Large Language Models,AI,Natural Language Processing
MLOps,AI,Machine Learning;Docker
Software Testing,QA,Programming Fundamentals
Selenium,QA,Software Testing
Playwright,QA,Software Testing;JavaScript
Computer Networking,Security,
Network Security,Security,Computer Networking;Linux
Ethical Hacking,Security,Network Security
UI Design,Design,
UX Research,Design,
Figma,Design,UI Design
Wireframing,Design,UI Design
Communication,Soft Skills,
Problem Solving,Soft Skills,
Teamwork,Soft Skills,
```

### `skill_aliases.csv`
py, python3 -> Python; js, javascript es6 -> JavaScript; ts -> TypeScript; reactjs, react.js -> React; nextjs -> Next.js; node, nodejs -> Node.js; express -> Express.js; postgres, psql -> PostgreSQL; mongo -> MongoDB; k8s -> Kubernetes; aws -> Amazon Web Services (AWS); azure -> Microsoft Azure; excel, ms excel -> Microsoft Excel; ml -> Machine Learning; dl -> Deep Learning; nlp -> Natural Language Processing; llm, genai, generative ai -> Large Language Models; sklearn -> Scikit-learn; tf -> TensorFlow; tableu -> Tableau; powerbi -> Power BI; dsa -> Data Structures and Algorithms; ci cd, github actions -> CI/CD; ux -> UX Research; ui -> UI Design; rest, rest api -> REST APIs; cpp -> C++.

### `job_roles.csv` (title, domain, required `Skill:level`, preferred `Skill:level`, RIASEC)
- Data Analyst | Data | SQL:2;Microsoft Excel:2;Statistics:2;Data Visualization:2 | Python:1;Tableau:2;Power BI:2;Communication:2 | CIE
- Data Scientist | Data | Python:3;Statistics:3;Pandas:2;Machine Learning:2;SQL:2 | Deep Learning:1;Data Visualization:2;Communication:2 | IRC
- Machine Learning Engineer | AI | Python:3;Machine Learning:3;Deep Learning:2;Git:2 | PyTorch:2;MLOps:2;Docker:2 | IRC
- AI / LLM Engineer | AI | Python:3;Large Language Models:2;REST APIs:2;Git:2 | Natural Language Processing:2;FastAPI:2;Docker:1 | IRE
- Backend Developer | Software | Programming Fundamentals:3;REST APIs:2;SQL:2;Git:2 | Docker:2;System Design:1;PostgreSQL:2 | IRC
- Frontend Developer | Software | HTML:3;CSS:3;JavaScript:3;React:2;Git:2 | TypeScript:2;Next.js:2;UI Design:1 | AIR
- Full Stack Developer | Software | JavaScript:3;React:2;Node.js:2;SQL:2;Git:2 | TypeScript:2;Docker:1;System Design:1 | IRA
- DevOps Engineer | Infrastructure | Linux:3;Docker:2;CI/CD:2;Git:2 | Kubernetes:2;Amazon Web Services (AWS):2;Python:1 | RIC
- Cloud Engineer | Infrastructure | Amazon Web Services (AWS):2;Linux:2;Computer Networking:2 | Microsoft Azure:1;Docker:2;Kubernetes:1 | RIC
- QA / Test Automation Engineer | Software | Software Testing:3;Programming Fundamentals:2;Git:1 | Selenium:2;Playwright:2;CI/CD:1 | CIR
- Cybersecurity Analyst | Security | Computer Networking:3;Linux:2;Network Security:2 | Ethical Hacking:2;Python:1 | IRC
- UI/UX Designer | Design | UI Design:3;UX Research:2;Figma:3;Wireframing:2 | HTML:1;CSS:1;Communication:2 | AIS

### `learning_resources.csv` (title, provider, skill, level, type, hours, cost, url). Use exactly these:
- CS50x Introduction to Computer Science | Harvard | Programming Fundamentals | 1 | COURSE | 60 | free | https://cs50.harvard.edu/x/
- CS50's Introduction to Programming with Python | Harvard | Python | 1 | COURSE | 40 | free | https://cs50.harvard.edu/python/
- Kaggle Learn: Python | Kaggle | Python | 1 | COURSE | 5 | free | https://www.kaggle.com/learn/python
- Kaggle Learn: Pandas | Kaggle | Pandas | 2 | COURSE | 4 | free | https://www.kaggle.com/learn/pandas
- Kaggle Learn: Intro to SQL | Kaggle | SQL | 1 | COURSE | 3 | free | https://www.kaggle.com/learn/intro-to-sql
- Kaggle Learn: Advanced SQL | Kaggle | SQL | 3 | COURSE | 4 | free | https://www.kaggle.com/learn/advanced-sql
- SQLBolt interactive lessons | SQLBolt | SQL | 1 | COURSE | 4 | free | https://sqlbolt.com/
- PostgreSQL official tutorial | PostgreSQL | PostgreSQL | 2 | COURSE | 6 | free | https://www.postgresql.org/docs/current/tutorial.html
- Kaggle Learn: Data Visualization | Kaggle | Data Visualization | 1 | COURSE | 4 | free | https://www.kaggle.com/learn/data-visualization
- Khan Academy Statistics and Probability | Khan Academy | Statistics | 1 | COURSE | 30 | free | https://www.khanacademy.org/math/statistics-probability
- Tableau free training videos | Tableau | Tableau | 1 | VIDEO | 6 | free | https://www.tableau.com/learn/training
- Power BI on Microsoft Learn | Microsoft | Power BI | 1 | COURSE | 8 | free | https://learn.microsoft.com/en-us/training/powerplatform/power-bi
- Google Data Analytics Professional Certificate | Google / Coursera | Data Visualization | 2 | COURSE | 180 | paid | https://www.coursera.org/professional-certificates/google-data-analytics
- Kaggle Learn: Intro to Machine Learning | Kaggle | Machine Learning | 1 | COURSE | 3 | free | https://www.kaggle.com/learn/intro-to-machine-learning
- Kaggle Learn: Intermediate Machine Learning | Kaggle | Scikit-learn | 2 | COURSE | 4 | free | https://www.kaggle.com/learn/intermediate-machine-learning
- Google Machine Learning Crash Course | Google | Machine Learning | 2 | COURSE | 15 | free | https://developers.google.com/machine-learning/crash-course
- Kaggle Learn: Intro to Deep Learning | Kaggle | Deep Learning | 2 | COURSE | 4 | free | https://www.kaggle.com/learn/intro-to-deep-learning
- Practical Deep Learning for Coders | fast.ai | PyTorch | 3 | COURSE | 40 | free | https://course.fast.ai/
- Hugging Face Learn courses | Hugging Face | Natural Language Processing | 2 | COURSE | 20 | free | https://huggingface.co/learn
- MDN Learn web development | Mozilla | HTML | 1 | COURSE | 20 | free | https://developer.mozilla.org/en-US/docs/Learn
- The Odin Project Foundations | The Odin Project | JavaScript | 1 | COURSE | 80 | free | https://www.theodinproject.com/
- React official Learn guide | Meta | React | 2 | COURSE | 12 | free | https://react.dev/learn
- TypeScript Handbook | Microsoft | TypeScript | 2 | COURSE | 10 | free | https://www.typescriptlang.org/docs/handbook/intro.html
- Node.js Learn | OpenJS Foundation | Node.js | 2 | COURSE | 8 | free | https://nodejs.org/en/learn
- FastAPI tutorial | FastAPI | FastAPI | 2 | COURSE | 8 | free | https://fastapi.tiangolo.com/tutorial/
- Django official tutorial | Django | Django | 2 | COURSE | 6 | free | https://docs.djangoproject.com/en/stable/intro/tutorial01/
- System Design Primer | GitHub (donnemartin) | System Design | 3 | COURSE | 25 | free | https://github.com/donnemartin/system-design-primer
- Learn Git Branching | learngitbranching.js.org | Git | 1 | COURSE | 3 | free | https://learngitbranching.js.org/
- Pro Git book | git-scm | Git | 2 | COURSE | 15 | free | https://git-scm.com/book/en/v2
- Linux Journey | Linux Journey | Linux | 1 | COURSE | 10 | free | https://linuxjourney.com/
- Docker Get Started | Docker | Docker | 1 | COURSE | 4 | free | https://docs.docker.com/get-started/
- Kubernetes Basics tutorial | Kubernetes | Kubernetes | 2 | COURSE | 4 | free | https://kubernetes.io/docs/tutorials/kubernetes-basics/
- AWS Skill Builder | Amazon | Amazon Web Services (AWS) | 1 | COURSE | 8 | free | https://skillbuilder.aws/
- Azure Fundamentals (AZ-900) | Microsoft | Microsoft Azure | 1 | COURSE | 10 | free | https://learn.microsoft.com/en-us/credentials/certifications/azure-fundamentals/
- roadmap.sh role roadmaps | roadmap.sh | System Design | 1 | VIDEO | 2 | free | https://roadmap.sh/
- NeetCode roadmap | NeetCode | Data Structures and Algorithms | 2 | PROJECT | 60 | free | https://neetcode.io/
- LeetCode practice | LeetCode | Data Structures and Algorithms | 2 | PROJECT | 40 | free | https://leetcode.com/
- Selenium documentation | Selenium | Selenium | 2 | COURSE | 6 | free | https://www.selenium.dev/documentation/
- Playwright getting started | Microsoft | Playwright | 2 | COURSE | 4 | free | https://playwright.dev/docs/intro
- OverTheWire Bandit wargame | OverTheWire | Linux | 2 | PROJECT | 10 | free | https://overthewire.org/wargames/bandit/
- TryHackMe beginner paths | TryHackMe | Ethical Hacking | 1 | PROJECT | 20 | free | https://tryhackme.com/
- Google UX Design Professional Certificate | Google / Coursera | UX Research | 1 | COURSE | 200 | paid | https://www.coursera.org/professional-certificates/google-ux-design
Then add one in-app **PROJECT** resource per skill without a resource (no URL, e.g. "Build a mini dashboard using Power BI", "Containerise your Flask app"), and one **QUIZ** resource (5 Gemini-generated MCQs at runtime, falls back to a static set) for each skill in job_roles.csv required lists.

### `students.csv` (synthetic, the only invented data)
40 students with Indian names, BTech/BCA/MCA/BSc across CSE, IT, ECE, EEE, Mechanical, Civil; years 1-4; skills only from the list above (or aliases and typos); realistic projects ("Attendance system using face recognition", "College event app in React", "Sales dashboard in Power BI"); real certification names (AWS Certified Cloud Practitioner, Google Data Analytics Certificate, NPTEL courses). Include these edge cases on purpose: free-text-only bio; typos and synonyms; explicit negation ("never used Python"); almost-empty profile; conflicting interests vs skills; great projects but empty skills column; non-CS branch; a duplicate ID and a malformed row (loader must skip and report, not crash).

### Seed script
`prisma/seed.ts` loads all CSVs, creates the Milestone catalog (below), creates demo users `student@demo.com`, `mentor@demo.com`, `admin@demo.com` (password `demo1234`), links each CSV student to a user, and gives `student@demo.com` **realistic history**: a generated learning path with 3 steps DONE and 1 IN_PROGRESS, 14 days of DailyActivity (with one gap day and a freeze used), current streak 6, 3 earned milestones, and ResourceStats with varied alpha/beta, so every screen looks alive in the demo. It must be safe to run twice (upserts).

## Engine rules (implement exactly, numbers in weights.ts)

1. **Three-state skills**: EVIDENCED / INFERRED / UNKNOWN / STATED_ABSENT. Only STATED_ABSENT counts as a true gap. Never mark a skill absent because it was not mentioned.
2. **Evidence weights**: internship 0.9, certification 0.9, project with outcome 0.85, completed course 0.7, listed skill 0.5, inferred from project 0.4, completed in-app step 0.8, quiz passed 0.9. Confidence = `1 - Π(1 - w_i)` (noisy-OR).
3. **Role fit** for each RoleSkill: evidenced -> `conf × min(1, userLevel/reqLevel)`; bridge (an adjacent/prerequisite-linked skill present) -> `0.6 × conf(adjacent)`; UNKNOWN -> low 0, point 0.3, high 1; STATED_ABSENT -> 0. `Fit = 0.65·Required + 0.20·Preferred + 0.15·InterestFit` (importance-weighted averages). Return `{low, point, high}` plus per-skill breakdown with evidence ids.
4. **Gaps**: classify as STATED_ABSENT, NOT_SHOWN_YET, BELOW_LEVEL, BRIDGEABLE. `priority = importance × (1 - coverage) × (1 + 0.5 × rolesSharingGap) / sqrt(hours)`.
5. **Skill tree**: build the DAG from SkillPrerequisite for the selected role's skills plus their ancestors. Node states: MASTERED (mastery ≥ 0.8), IN_PROGRESS, AVAILABLE (all prereqs mastered or evidenced), LOCKED, UNKNOWN (dashed). Layout with dagre top-to-bottom.
6. **Path planner**: topological sort of gap skills, pick highest-priority AVAILABLE skill each step; choose resource at level = current level + 1 (zone of proximal development), ranked by resource effectiveness (see adapt), then fewer hours. Only use resources from the DB; if none exist show "No resource in catalog".
7. **Clarify**: for each UNKNOWN skill, recompute top-3 role ranking with it present vs absent; return the 3 skills that change ranking most as yes/some/no questions.
8. **What-if**: given resource ids, simulate completion (adds evidence 0.8 at resource level) and return new fit ranges for top roles.

## Self-learning and adjusting mechanism (`lib/engine/adapt.ts`, key differentiator)

On every TaskEvent:
- **Mastery update (Bayesian Knowledge Tracing-lite)**: completion or quiz pass raises `mastery` with `m' = m + (1 - m) × learnRate` (learnRate 0.35 for completion, 0.5 for quiz pass); quiz fail applies `m' = m × 0.7`. Update UserSkill state/confidence and add Evidence.
- **Personal pace factor**: `paceFactor = EMA(actualMinutes / (resource.hours × 60))`, alpha 0.3. All future step time estimates are multiplied by it ("At your pace this takes ~4h").
- **Difficulty adjustment**: 2 skips or a failed quiz on a skill -> insert an easier resource (level − 1) or a prerequisite step; fast completion (pace < 0.6) and self-rating ≥ 4 -> offer to skip ahead one level.
- **Global resource learning (multi-armed bandit)**: ResourceStats Beta(alpha, beta). Completion with selfRating ≥ 3 -> alpha += 1; skip or rating ≤ 2 -> beta += 1. Planner ranks resources by Thompson sample (or mean alpha/(alpha+beta) for deterministic tests). So resources that work for students rise for everyone.
- **Re-plan**: after each event, recompute tree states, unlock nodes, re-run path planner, bump LearningPath.version, and return a short "what changed and why" list the UI shows as a toast and in a Path History panel.
- After every event also call `lib/engine/progress.ts` (streaks, XP, milestones) below.

## Streaks, XP and milestones for consistency (`lib/engine/progress.ts`, pure functions)

Day boundaries use **Asia/Kolkata** time.
- **Qualifying activity**: completing a step, passing a quiz, adding proof (evidence) or ≥ 15 minutes logged on an in-progress step. One per day keeps the streak.
- **Daily streak with slack**: a missed day uses a **freeze** automatically if available, otherwise the streak resets. Earn +1 freeze for every 7-day streak (max 2 stored). Never show guilt or "you lost it" messages; after a reset show "Welcome back, let's start a new run" (Comeback milestone).
- **Weekly goal**: user sets minutes per week (default 180) at onboarding; show a weekly ring that fills from DailyActivity minutes.
- **XP and levels**: step completion = `round(resource.hours × 10)` XP (min 10), quiz pass 25, proof added 15, milestone gives its own XP. `level = floor(sqrt(xp / 50)) + 1`. Show "120 XP to Level 5".
- **Activity heatmap**: GitHub-style 12-week calendar from DailyActivity on the progress page.
- **Milestones catalog (seed it)**: First Step (first step completed), On a Roll (3-day streak), Week Warrior (7-day), Unstoppable (30-day), Comeback (active again after a reset), First Skill Mastered (mastery ≥ 0.8), Branch Complete (every skill in one tree branch mastered), Halfway There / Almost Ready / Role Ready (top role point fit ≥ 50% / 75% / 90%), Proof Builder (5 evidence items), Quick Learner (3 steps at pace < 0.7), Planner (5 if-then plans written), Goal Getter (weekly goal met).
- **Goal gradient**: on the cockpit show the next closest milestone with progress ("2 steps to Branch Complete").
- **Celebration**: when a milestone unlocks, show a modal with `canvas-confetti`, the badge, XP gained and what it means; mark `seen` after closing.
- **Mentor view** shows each student's streak and last active date so mentors can nudge inactive students.

## Psychology layer (apply in UI copy and logic)

- Endowed progress: readiness ring starts at the real existing coverage; show "You're 70% of the way to Backend Developer".
- Strengths first: cockpit shows proven skills before gaps. Gaps are called "Next skills"; unknowns are "Not shown yet" with an "I have this, add proof" button.
- Choice overload: show one hero role + 2 alternates; full list behind "See all roles".
- Implementation intentions: each path step has an input "If it is ___, then I will ___".
- Interest fit: a 6-question RIASEC mini quiz gives an Interest Fit badge (15% weight, never overrides skills).
- Scores always shown as ranges, never fake-precise.

## Pages

1. `/` landing (hero, 3 feature cards, Login/Signup)
2. `/login`, `/signup`
3. `/app/onboarding`: tabs "Just type" (free text, paste resume, optional Cloudinary PDF/avatar upload) and "Form"; live completeness ring; then up to 3 clarify question cards; then RIASEC mini quiz (skippable)
4. `/app` cockpit: strengths chips, hero role card with animated fit ring and range, 2 alternates, top 3 next skills, streak flame with freezes left, XP level bar, weekly goal ring, next-milestone card
5. `/app/roles/[id]`: four bars (Required, Preferred, Evidence strength, Interest fit), gaps grouped by state, **evidence drawer** (shadcn Sheet) opens on any skill click showing source text, type, weight
6. `/app/tree`: interactive skill tree (React Flow), colour by state, click node -> evidence + resources
7. `/app/path`: vertical timeline of steps with Start / Complete (actual minutes + 1-5 rating) / Skip buttons, if-then input, what-if toggles that live-update the fit ring, Path History of adjustments
8. `/app/progress`: streak stats, 12-week activity heatmap, XP and level, weekly goal setting, milestone grid (earned in colour, locked greyed with "how to earn")
9. `/app/mentor` (MENTOR/ADMIN): cohort heatmap of gaps (skills × roles) and most-needed resources
10. `/app/admin/batch` (ADMIN): button runs engine over every student, table of top role, fit range, completeness, flags (ambiguous, malformed, unmapped skills), summary charts
11. `/app/about-data`: stated assumptions and data sources (skill naming aligned with Lightcast Open Skills / O*NET; resources are real public courses; students are synthetic)

## API routes

`POST /api/auth/signup|login|logout`, `GET /api/auth/me`, `POST /api/profile` (form or text -> extract -> normalize -> save), `GET /api/profile/clarify`, `POST /api/profile/clarify`, `GET /api/match`, `GET /api/roles/[id]/gaps`, `GET /api/tree?roleId=`, `POST /api/path` (generate), `POST /api/path/steps/[id]/event` (STARTED|COMPLETED|SKIPPED|QUIZ_*), `POST /api/whatif`, `POST /api/upload/sign` (Cloudinary), `GET /api/progress` (streak, xp, level, weekly goal, heatmap, milestones), `PATCH /api/progress/goal`, `POST /api/milestones/[id]/seen`, `GET /api/mentor/cohort`, `POST /api/admin/batch`. Validate all inputs with zod; return consistent `{ data, error }` JSON.

## Build order (one hour, commit after each)

1. (0-10 min) Scaffold Next.js, Tailwind, shadcn, Prisma schema, CSVs, seed script, `.env.example`.
2. (10-20) JWT auth + middleware + login/signup pages.
3. (20-35) `lib/engine` (normalize, evidence, match, gaps, tree, path) + Gemini extractor with fallback + profile/match APIs. Add a few vitest unit tests for negation, synonyms, empty profile.
4. (35-48) Cockpit, role page with evidence drawer, skill tree, path page.
5. (48-55) adapt.ts + progress.ts (streak, XP, milestones, confetti) + step events + re-plan toast, what-if, clarify questions.
6. (55-60) Progress page, batch eval page, mentor heatmap, README (setup, architecture diagram in Mermaid, assumptions, data sources, demo script). If time runs short, cut mentor heatmap first, then RIASEC quiz, then the activity heatmap, never the core flow or the streak.

## Done means

- `npm install && npx prisma migrate dev && npx prisma db seed && npm run dev` works.
- Demo login works; a free-text bio produces skills, role ranges, gaps, a tree and a path.
- Completing or skipping a step visibly changes mastery, tree node states, time estimates and the path, with an explanation.
- Completing a step adds XP, extends the streak, and unlocks a milestone with confetti when its rule is met; `student@demo.com` opens with a live streak, history and badges.
- All resource URLs come only from the list in this prompt.
- `npx tsx scripts/batch-eval.ts` runs on every student without crashing.
- No hardcoded secrets; app still works without `GEMINI_API_KEY` and without Cloudinary.
