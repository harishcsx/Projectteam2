import { Badge } from "@/components/ui/badge";

const GAP: Record<string, { label: string; variant: "default" | "amber" | "coral" | "muted" | "dashed" }> = {
  STATED_ABSENT: { label: "You said not yet", variant: "coral" },
  BELOW_LEVEL: { label: "Level up", variant: "default" },
  BRIDGEABLE: { label: "Bridgeable", variant: "amber" },
  NOT_SHOWN_YET: { label: "Not shown yet", variant: "dashed" },
  MET: { label: "Proven", variant: "default" },
  BRIDGE: { label: "Bridgeable", variant: "amber" },
  UNKNOWN: { label: "Not shown yet", variant: "dashed" },
  EVIDENCED: { label: "Evidenced", variant: "default" },
  INFERRED: { label: "Inferred", variant: "muted" },
};

export function StateBadge({ state }: { state: string }) {
  const s = GAP[state] ?? { label: state, variant: "muted" as const };
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export const EVIDENCE_LABEL: Record<string, string> = {
  INTERNSHIP: "Internship",
  CERTIFICATION: "Certification",
  PROJECT_OUTCOME: "Project with outcome",
  COURSE_COMPLETED: "Completed course",
  LISTED_SKILL: "Listed skill",
  INFERRED_FROM_PROJECT: "Inferred from project",
  STEP_COMPLETED: "Completed in-app step",
  QUIZ_PASSED: "Quiz passed",
  SELF_CLAIM: "Self-reported",
  CLARIFY_SOME: "Some experience (self-reported)",
  NEGATION: "Stated not used",
};
