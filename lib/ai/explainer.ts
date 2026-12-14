/** Optional friendly rephrasing of engine output. Numbers are never produced by the LLM. */
import { Type } from "@google/genai";
import { z } from "zod";
import { generateJson } from "./gemini";

const Out = z.object({ summary: z.string().max(400) });

export function templateSummary(role: string, lowPct: number, highPct: number, strengths: string[], next: string[]): string {
  const s = strengths.length ? `Your strongest proof: ${strengths.slice(0, 3).join(", ")}.` : "Add a project or certificate to show your strengths.";
  const n = next.length ? ` Next skills: ${next.slice(0, 3).join(", ")}.` : "";
  return `You're ${lowPct}–${highPct}% of the way to ${role}. ${s}${n}`;
}

export async function explainFit(role: string, lowPct: number, highPct: number, strengths: string[], next: string[]): Promise<string> {
  const base = templateSummary(role, lowPct, highPct, strengths, next);
  const raw = await generateJson(
    `Rephrase this for a student in one or two warm, encouraging sentences. Keep every number and skill name exactly as written; add no new numbers or skills.\n\n${base}`,
    { type: Type.OBJECT, properties: { summary: { type: Type.STRING } }, required: ["summary"] },
    { retries: 0, timeoutMs: 6000 },
  );
  const p = raw ? Out.safeParse(raw) : null;
  return p?.success ? p.data.summary : base;
}
