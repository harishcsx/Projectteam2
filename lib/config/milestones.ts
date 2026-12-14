export type MilestoneDef = {
  code: string;
  title: string;
  description: string;
  howTo: string;
  icon: string; // lucide icon name
  xp: number;
  category: "STREAK" | "SKILL" | "ROLE" | "EVIDENCE" | "PATH";
  /** target for goal-gradient progress display */
  target: number;
};

export const MILESTONES: MilestoneDef[] = [
  { code: "FIRST_STEP", title: "First Step", description: "You completed your first learning step.", howTo: "Complete any step on your path.", icon: "Footprints", xp: 20, category: "PATH", target: 1 },
  { code: "ON_A_ROLL", title: "On a Roll", description: "Three days of learning in a row.", howTo: "Be active 3 days in a row.", icon: "Flame", xp: 30, category: "STREAK", target: 3 },
  { code: "WEEK_WARRIOR", title: "Week Warrior", description: "A full week of consistent learning.", howTo: "Reach a 7-day streak.", icon: "CalendarCheck", xp: 70, category: "STREAK", target: 7 },
  { code: "UNSTOPPABLE", title: "Unstoppable", description: "Thirty days of steady progress.", howTo: "Reach a 30-day streak.", icon: "Rocket", xp: 300, category: "STREAK", target: 30 },
  { code: "COMEBACK", title: "Comeback", description: "Welcome back, a new run has started.", howTo: "Return and be active after a break.", icon: "RefreshCcw", xp: 25, category: "STREAK", target: 1 },
  { code: "FIRST_SKILL_MASTERED", title: "First Skill Mastered", description: "One skill reached 80% mastery.", howTo: "Bring any skill to 80% mastery.", icon: "Award", xp: 50, category: "SKILL", target: 1 },
  { code: "BRANCH_COMPLETE", title: "Branch Complete", description: "Every skill in one tree branch is mastered.", howTo: "Master a skill and all its prerequisites.", icon: "GitBranch", xp: 80, category: "SKILL", target: 1 },
  { code: "HALFWAY_THERE", title: "Halfway There", description: "Your top role fit passed 50%.", howTo: "Reach a 50% point fit for your top role.", icon: "Milestone", xp: 40, category: "ROLE", target: 50 },
  { code: "ALMOST_READY", title: "Almost Ready", description: "Your top role fit passed 75%.", howTo: "Reach a 75% point fit for your top role.", icon: "Target", xp: 80, category: "ROLE", target: 75 },
  { code: "ROLE_READY", title: "Role Ready", description: "Your top role fit passed 90%.", howTo: "Reach a 90% point fit for your top role.", icon: "Trophy", xp: 150, category: "ROLE", target: 90 },
  { code: "PROOF_BUILDER", title: "Proof Builder", description: "Five pieces of evidence on record.", howTo: "Collect 5 evidence items (projects, certificates, steps, quizzes).", icon: "FileCheck", xp: 40, category: "EVIDENCE", target: 5 },
  { code: "QUICK_LEARNER", title: "Quick Learner", description: "Three steps finished faster than estimated.", howTo: "Complete 3 steps at under 70% of the estimated time.", icon: "Zap", xp: 40, category: "PATH", target: 3 },
  { code: "PLANNER", title: "Planner", description: "Five if-then plans written.", howTo: "Write 5 'If it is ___, then I will ___' plans.", icon: "ListChecks", xp: 30, category: "PATH", target: 5 },
  { code: "GOAL_GETTER", title: "Goal Getter", description: "You met your weekly minutes goal.", howTo: "Log your weekly goal minutes in one week.", icon: "CircleCheckBig", xp: 50, category: "STREAK", target: 1 },
];
