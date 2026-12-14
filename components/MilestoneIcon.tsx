import { Award, CalendarCheck, CircleCheckBig, FileCheck, Flame, Footprints, GitBranch, ListChecks, Milestone, RefreshCcw, Rocket, Target, Trophy, Zap, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = { Award, CalendarCheck, CircleCheckBig, FileCheck, Flame, Footprints, GitBranch, ListChecks, Milestone, RefreshCcw, Rocket, Target, Trophy, Zap };

export function MilestoneIcon({ name, className }: { name: string; className?: string }) {
  const I = ICONS[name] ?? Award;
  return <I className={className} />;
}
