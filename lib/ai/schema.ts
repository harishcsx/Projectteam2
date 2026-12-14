import { z } from "zod";

/** What the LLM (or fallback) may return. No scores, no numbers except the stated study year. */
export const MentionSchema = z.object({
  raw: z.string().min(1).max(80),
  evidenceType: z.enum(["INTERNSHIP", "CERTIFICATION", "PROJECT_OUTCOME", "COURSE_COMPLETED", "LISTED_SKILL", "INFERRED_FROM_PROJECT"]),
  negated: z.boolean(),
  sourceText: z.string().max(400),
});
export type Mention = z.infer<typeof MentionSchema>;

export const ExtractionSchema = z.object({
  degree: z.string().nullable().optional(),
  branch: z.string().nullable().optional(),
  year: z.number().int().min(1).max(5).nullable().optional(),
  interests: z.array(z.string()).default([]),
  projects: z.array(z.string()).default([]),
  certifications: z.array(z.string()).default([]),
  internships: z.array(z.string()).default([]),
  mentions: z.array(MentionSchema).default([]),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

export const ProfileFormSchema = z.object({
  name: z.string().max(100).optional(),
  degree: z.string().max(40).optional().nullable(),
  branch: z.string().max(60).optional().nullable(),
  year: z.coerce.number().int().min(1).max(5).optional().nullable(),
  skills: z.array(z.string().max(60)).max(60).default([]),
  projects: z.array(z.string().max(400)).max(20).default([]),
  certifications: z.array(z.string().max(200)).max(20).default([]),
  internships: z.array(z.string().max(300)).max(10).default([]),
  interests: z.array(z.string().max(40)).max(20).default([]),
  bio: z.string().max(4000).optional().nullable(),
});
export type ProfileForm = z.infer<typeof ProfileFormSchema>;
