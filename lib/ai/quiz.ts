/** 5-question MCQ quick checks: Gemini when available, otherwise a static bank. */
import { Type } from "@google/genai";
import { z } from "zod";
import { generateJson } from "./gemini";

export const QuizSchema = z.object({
  questions: z
    .array(z.object({ q: z.string().min(5), options: z.array(z.string()).length(4), answer: z.number().int().min(0).max(3) }))
    .length(5),
});
export type Quiz = z.infer<typeof QuizSchema>;
type Q = Quiz["questions"][number];

const BANK: Record<string, Q[]> = {
  SQL: [
    { q: "Which clause filters rows after aggregation?", options: ["WHERE", "HAVING", "ORDER BY", "LIMIT"], answer: 1 },
    { q: "Which JOIN keeps all rows from the left table?", options: ["INNER JOIN", "CROSS JOIN", "LEFT JOIN", "SELF JOIN"], answer: 2 },
    { q: "COUNT(*) vs COUNT(col): which ignores NULLs?", options: ["COUNT(*)", "COUNT(col)", "Both", "Neither"], answer: 1 },
    { q: "Which keyword removes duplicate rows from a result?", options: ["UNIQUE", "DISTINCT", "DEDUPE", "GROUP"], answer: 1 },
    { q: "A primary key must be…", options: ["Nullable", "Unique and not null", "A string", "Indexed only in MySQL"], answer: 1 },
  ],
  Git: [
    { q: "Which command creates a new branch and switches to it?", options: ["git branch -d x", "git switch -c x", "git merge x", "git stash x"], answer: 1 },
    { q: "What does git pull do?", options: ["Push commits", "Fetch and integrate remote changes", "Delete a branch", "Create a tag"], answer: 1 },
    { q: "Which file lists paths Git should not track?", options: [".gitkeep", ".gitignore", ".gitconfig", "README"], answer: 1 },
    { q: "Which command shows unstaged changes?", options: ["git log", "git diff", "git show HEAD", "git blame"], answer: 1 },
    { q: "A merge conflict happens when…", options: ["Two branches change the same lines", "You push twice", "A branch is deleted", "You commit an empty file"], answer: 0 },
  ],
  Python: [
    { q: "What does len([1, 2, 3]) return?", options: ["2", "3", "6", "An error"], answer: 1 },
    { q: "Which type is immutable?", options: ["list", "dict", "tuple", "set"], answer: 2 },
    { q: "What does `[x*2 for x in range(3)]` produce?", options: ["[0, 2, 4]", "[2, 4, 6]", "[0, 1, 2]", "[1, 2, 3]"], answer: 0 },
    { q: "Which keyword defines a function?", options: ["func", "def", "lambda only", "function"], answer: 1 },
    { q: "How do you handle an exception?", options: ["try / except", "catch / throw", "if / error", "guard"], answer: 0 },
  ],
  Statistics: [
    { q: "The median of 2, 9, 4 is…", options: ["4", "5", "9", "2"], answer: 0 },
    { q: "Standard deviation measures…", options: ["Central value", "Spread", "Skew only", "Sample size"], answer: 1 },
    { q: "A p-value below 0.05 usually means…", options: ["The null is proven true", "Evidence against the null", "No effect", "Bad data"], answer: 1 },
    { q: "Correlation of -0.9 indicates…", options: ["No relation", "Strong negative relation", "Weak positive", "Causation"], answer: 1 },
    { q: "Which is most affected by outliers?", options: ["Median", "Mode", "Mean", "IQR"], answer: 2 },
  ],
  "REST APIs": [
    { q: "Which HTTP method is idempotent and used to replace a resource?", options: ["POST", "PUT", "PATCH", "CONNECT"], answer: 1 },
    { q: "Status code for 'created'?", options: ["200", "201", "204", "302"], answer: 1 },
    { q: "Status code when the client is not authenticated?", options: ["401", "403", "404", "500"], answer: 0 },
    { q: "REST resources are identified by…", options: ["URIs", "Cookies", "Sessions", "Ports"], answer: 0 },
    { q: "Which is a safe method?", options: ["DELETE", "POST", "GET", "PUT"], answer: 2 },
  ],
  Linux: [
    { q: "Which command lists files?", options: ["cd", "ls", "pwd", "cat"], answer: 1 },
    { q: "chmod 755 gives the owner…", options: ["read only", "read/write/execute", "write only", "nothing"], answer: 1 },
    { q: "Which command shows running processes?", options: ["ps", "mv", "touch", "grep"], answer: 0 },
    { q: "Where are most system config files?", options: ["/home", "/etc", "/tmp", "/bin"], answer: 1 },
    { q: "Pipe `|` does what?", options: ["Runs in background", "Sends output of one command into another", "Redirects to a file", "Comments a line"], answer: 1 },
  ],
  HTML: [
    { q: "Which tag is best for the main navigation?", options: ["<div>", "<nav>", "<section>", "<span>"], answer: 1 },
    { q: "Alt text on images is for…", options: ["SEO only", "Accessibility and fallback", "Styling", "Caching"], answer: 1 },
    { q: "Which element creates a link?", options: ["<link>", "<a>", "<href>", "<url>"], answer: 1 },
    { q: "Form field labels should use…", options: ["<label for>", "<p>", "placeholder only", "<legend> always"], answer: 0 },
    { q: "Which is a block-level element?", options: ["<span>", "<a>", "<div>", "<em>"], answer: 2 },
  ],
  CSS: [
    { q: "Which property makes a flex container?", options: ["display: flex", "position: flex", "flex: 1", "float: flex"], answer: 0 },
    { q: "Highest specificity among these?", options: [".card", "#main", "div", "*"], answer: 1 },
    { q: "Media queries are used for…", options: ["Animations", "Responsive layouts", "Fonts only", "Variables"], answer: 1 },
    { q: "The box model order from inside out:", options: ["content, padding, border, margin", "margin, border, padding, content", "content, border, padding, margin", "padding, content, margin, border"], answer: 0 },
    { q: "Which unit is relative to the root font size?", options: ["em", "rem", "px", "vh"], answer: 1 },
  ],
  JavaScript: [
    { q: "Which declares a block-scoped constant?", options: ["var", "let", "const", "static"], answer: 2 },
    { q: "`[1,2,3].map(x => x + 1)` returns…", options: ["[2,3,4]", "6", "[1,2,3]", "undefined"], answer: 0 },
    { q: "`===` compares…", options: ["Value only", "Value and type", "References only", "Strings only"], answer: 1 },
    { q: "`await` can be used inside…", options: ["Any function", "async functions (and modules)", "Loops only", "Classes only"], answer: 1 },
    { q: "Which is NOT a primitive?", options: ["string", "number", "object", "boolean"], answer: 2 },
  ],
  Docker: [
    { q: "A Dockerfile builds…", options: ["A container", "An image", "A volume", "A network"], answer: 1 },
    { q: "Which command runs a container?", options: ["docker build", "docker run", "docker push", "docker tag"], answer: 1 },
    { q: "Data that survives container removal belongs in…", options: ["The image layer", "A volume", "ENV vars", "The tag"], answer: 1 },
    { q: "`EXPOSE 3000` in a Dockerfile…", options: ["Publishes the port to the host", "Documents the port the app uses", "Opens the firewall", "Starts the app"], answer: 1 },
    { q: "Multi-stage builds help to…", options: ["Shrink final images", "Run two apps", "Speed up networks", "Encrypt images"], answer: 0 },
  ],
};

function generic(skill: string): Q[] {
  return [
    { q: `What is the best first step to get better at ${skill}?`, options: ["Memorise definitions", "Build a small project that uses it", "Watch videos only", "Skip the basics"], answer: 1 },
    { q: `How do you show an employer that you know ${skill}?`, options: ["List it on your CV only", "Link a project or certificate with a result", "Mention it in an interview only", "You can't"], answer: 1 },
    { q: `When you get stuck with ${skill}, the most effective move is to…`, options: ["Give up", "Read the official docs and make a minimal example", "Copy random code", "Wait"], answer: 1 },
    { q: `Which habit helps you retain ${skill}?`, options: ["Cramming once", "Spaced, regular practice", "Only reading", "Avoiding feedback"], answer: 1 },
    { q: `Teaching ${skill} to a friend mainly helps you…`, options: ["Waste time", "Find gaps in your own understanding", "Avoid practice", "Nothing"], answer: 1 },
  ];
}

export async function getQuiz(skill: string): Promise<{ quiz: Quiz; source: "gemini" | "static" }> {
  const raw = await generateJson(
    `Write 5 multiple-choice questions (4 options each, one correct, index in "answer") testing practical beginner-to-intermediate knowledge of ${skill} for a college student. Keep questions short and unambiguous.`,
    {
      type: Type.OBJECT,
      properties: {
        questions: {
          type: Type.ARRAY,
          items: { type: Type.OBJECT, properties: { q: { type: Type.STRING }, options: { type: Type.ARRAY, items: { type: Type.STRING } }, answer: { type: Type.INTEGER } }, required: ["q", "options", "answer"] },
        },
      },
      required: ["questions"],
    },
    { retries: 1, timeoutMs: 15000 },
  );
  const p = raw ? QuizSchema.safeParse(raw) : null;
  if (p?.success) return { quiz: p.data, source: "gemini" };
  return { quiz: { questions: BANK[skill] ?? generic(skill) }, source: "static" };
}
