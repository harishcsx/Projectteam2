/** Every tunable number in SkillScope lives here. Engine modules import from this file only. */

export const EVIDENCE_WEIGHTS = {
  INTERNSHIP: 0.9,
  CERTIFICATION: 0.9,
  PROJECT_OUTCOME: 0.85,
  COURSE_COMPLETED: 0.7,
  LISTED_SKILL: 0.5,
  INFERRED_FROM_PROJECT: 0.4,
  STEP_COMPLETED: 0.8,
  QUIZ_PASSED: 0.9,
  SELF_CLAIM: 0.5, // "I have this" / clarify "yes" = same as a listed skill until proof arrives
  CLARIFY_SOME: 0.3, // clarify "some"
} as const;
export type EvidenceType = keyof typeof EVIDENCE_WEIGHTS;

/** Level implied by evidence type (1 beginner .. 4 expert). */
export const EVIDENCE_LEVEL: Record<EvidenceType, number> = {
  INTERNSHIP: 3,
  CERTIFICATION: 2,
  PROJECT_OUTCOME: 3,
  COURSE_COMPLETED: 2,
  LISTED_SKILL: 2,
  INFERRED_FROM_PROJECT: 1,
  STEP_COMPLETED: 2,
  QUIZ_PASSED: 2,
  SELF_CLAIM: 2,
  CLARIFY_SOME: 1,
};

export const STATE_THRESHOLDS = {
  evidencedMinConfidence: 0.5, // confidence >= this => EVIDENCED (a directly stated skill), else INFERRED
};

export const FIT = {
  wRequired: 0.65,
  wPreferred: 0.2,
  wInterest: 0.15,
  bridgeFactor: 0.6,
  unknown: { low: 0, point: 0.3, high: 1 },
  interestNeutral: { low: 0.3, point: 0.5, high: 0.7 }, // when no RIASEC/interest info
  requiredImportance: 1.0,
  preferredImportance: 0.5,
};

export const GAPS = {
  shareBoost: 0.5, // (1 + 0.5 * rolesSharingGap)
  defaultHours: 6,
};

export const TREE = { masteredAt: 0.8 };

export const ADAPT = {
  learnRateCompletion: 0.35,
  learnRateQuiz: 0.5,
  quizFailDecay: 0.7,
  paceEmaAlpha: 0.3,
  skipsBeforeEasier: 2,
  fastPace: 0.6,
  fastRating: 4,
  goodRating: 3,
  badRating: 2,
  paceClamp: [0.3, 3] as [number, number],
};

export const PROGRESS = {
  timezone: "Asia/Kolkata",
  qualifyingMinutes: 15,
  freezeEvery: 7,
  maxFreezes: 2,
  defaultWeeklyGoal: 180,
  xp: { quizPassed: 25, proofAdded: 15, stepMin: 10, perHour: 10 },
  levelDivisor: 50,
  quickLearnerPace: 0.7,
};

export const PATH = { maxSteps: 8 };

export const CLARIFY = { maxQuestions: 3, topK: 3 };

export const NORMALIZE = { fuzzyMaxDistanceRatio: 0.34, fuzzyMinLength: 4 };
