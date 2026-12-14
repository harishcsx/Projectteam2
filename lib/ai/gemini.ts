/** Gemini client with retry and an in-memory cache. Returns null when no key / on failure. */
import { GoogleGenAI } from "@google/genai";
import crypto from "node:crypto";

let client: GoogleGenAI | null | undefined;
const cache = new Map<string, unknown>();

export const geminiEnabled = () => !!process.env.GEMINI_API_KEY;

function getClient(): GoogleGenAI | null {
  if (client !== undefined) return client;
  client = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;
  return client;
}

/** Calls Gemini with a JSON responseSchema. Caller validates with zod. */
export async function generateJson(prompt: string, responseSchema: object, opts: { retries?: number; timeoutMs?: number } = {}): Promise<unknown | null> {
  const ai = getClient();
  if (!ai) return null;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const key = crypto.createHash("sha256").update(model + prompt + JSON.stringify(responseSchema)).digest("hex");
  if (cache.has(key)) return cache.get(key);
  const retries = opts.retries ?? 2;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await Promise.race([
        ai.models.generateContent({
          model,
          contents: prompt,
          config: { responseMimeType: "application/json", responseSchema: responseSchema as never, temperature: 0.1 },
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("gemini timeout")), opts.timeoutMs ?? 20000)),
      ]);
      const text = res.text;
      if (!text) throw new Error("empty response");
      const json = JSON.parse(text);
      if (cache.size > 500) cache.clear();
      cache.set(key, json);
      return json;
    } catch (e) {
      if (attempt === retries) {
        console.warn("[gemini] giving up:", (e as Error).message);
        return null;
      }
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    }
  }
  return null;
}
