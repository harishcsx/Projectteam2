/**
 * Profile extraction: Gemini (structured JSON, zod-validated) with deterministic fallback.
 * The LLM only extracts mentions; weights and scores come from lib/engine.
 */
import { Type } from "@google/genai";
import type { Catalog } from "@/lib/engine/types";
import { generateJson } from "./gemini";
import { ExtractionSchema, type Extraction, type ProfileForm } from "./schema";
import { extractFromForm, extractFromText } from "./fallbackExtractor";

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    degree: { type: Type.STRING, nullable: true },
    branch: { type: Type.STRING, nullable: true },
    year: { type: Type.INTEGER, nullable: true },
    interests: { type: Type.ARRAY, items: { type: Type.STRING } },
    projects: { type: Type.ARRAY, items: { type: Type.STRING } },
    certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
    internships: { type: Type.ARRAY, items: { type: Type.STRING } },
    mentions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          raw: { type: Type.STRING },
          evidenceType: { type: Type.STRING, enum: ["INTERNSHIP", "CERTIFICATION", "PROJECT_OUTCOME", "COURSE_COMPLETED", "LISTED_SKILL", "INFERRED_FROM_PROJECT"] },
          negated: { type: Type.BOOLEAN },
          sourceText: { type: Type.STRING },
        },
        required: ["raw", "evidenceType", "negated", "sourceText"],
      },
    },
  },
  required: ["interests", "projects", "certifications", "internships", "mentions"],
};

function prompt(text: string, catalog: Catalog) {
  return `You extract skills from an Indian college student's profile. Do NOT score anything.
Allowed skill names (map synonyms and typos to these exact names): ${catalog.skills.map((s) => s.name).join(", ")}.
For each skill evidence, return a mention with:
- raw: the canonical skill name from the list (or the text as written if it is not in the list)
- evidenceType: INTERNSHIP if used in an internship/job; CERTIFICATION if a certificate covers it; PROJECT_OUTCOME if used in a project with a concrete outcome (users, accuracy, deployment); COURSE_COMPLETED for a finished course; LISTED_SKILL if simply listed or claimed; INFERRED_FROM_PROJECT if the project clearly implies it but does not name it.
- negated: true ONLY if the student explicitly says they have NOT used it (e.g. "never used Python"). Never mark a skill negated just because it is missing.
- sourceText: the exact sentence it came from.
Also extract degree, branch, year (1-5), interests, projects, certifications, internships if stated.

PROFILE:
"""${text.slice(0, 6000)}"""`;
}

export type ExtractResult = { extraction: Extraction; source: "gemini" | "fallback" };

export async function extractProfile(input: { text?: string | null; form?: ProfileForm | null }, catalog: Catalog, opts: { allowLLM?: boolean } = {}): Promise<ExtractResult> {
  const text = input.text?.trim();
  const fallback = () => (input.form ? extractFromForm(input.form, catalog) : extractFromText(text ?? "", catalog));
  if (opts.allowLLM !== false && text) {
    const raw = await generateJson(prompt(text, catalog), RESPONSE_SCHEMA);
    const parsed = raw ? ExtractionSchema.safeParse(raw) : null;
    if (parsed?.success) {
      // merge with deterministic extraction so a model omission never loses explicit evidence
      const fb = fallback();
      return { extraction: { ...parsed.data, mentions: [...parsed.data.mentions, ...fb.mentions] }, source: "gemini" };
    }
  }
  return { extraction: fallback(), source: "fallback" };
}
