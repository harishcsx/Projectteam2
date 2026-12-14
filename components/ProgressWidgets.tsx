"use client";
import { motion } from "framer-motion";
import { Flame, Snowflake } from "lucide-react";
import { Progress } from "@/components/ui/progress";

export function StreakFlame({ current, freezes, activeToday, needsComeback }: { current: number; freezes: number; activeToday: boolean; needsComeback?: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <div className={`grid h-14 w-14 place-items-center rounded-2xl ${current > 0 ? "bg-amber/15" : "bg-white/5"}`}>
        <Flame className={`h-8 w-8 ${current > 0 ? "animate-flame text-amber" : "text-slate-500"}`} />
      </div>
      <div>
        <p className="num text-2xl font-bold">
          {current} <span className="text-sm font-normal text-slate-400">day{current === 1 ? "" : "s"}</span>
        </p>
        <p className="text-xs text-slate-400">
          {needsComeback ? "Welcome back, let's start a new run" : activeToday ? "Today counted. Nice." : "One step today keeps it going"}
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-xs text-sky-300">
          <Snowflake className="h-3 w-3" /> {freezes} freeze{freezes === 1 ? "" : "s"} left
        </p>
      </div>
    </div>
  );
}

export function XpBar({ xp }: { xp: { level: number; xp: number; toNext: number; ratio: number; next: number } }) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="num text-2xl font-bold">
          Level {xp.level}
        </p>
        <p className="num text-xs text-slate-400">{xp.xp} XP</p>
      </div>
      <Progress value={xp.ratio * 100} className="mt-2 h-2.5" indicatorClassName="bg-gradient-to-r from-teal to-amber" />
      <p className="mt-1.5 text-xs text-slate-400">
        <span className="num text-slate-200">{xp.toNext} XP</span> to Level {xp.level + 1}
      </p>
    </div>
  );
}

export function GoalRing({ minutes, goal, size = 64 }: { minutes: number; goal: number; size?: number }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = Math.min(1, minutes / Math.max(1, goal));
  return (
    <div className="flex items-center gap-4">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} fill="none" />
          <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={ratio >= 1 ? "#F59E0B" : "#14B8A6"} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - ratio) }} transition={{ duration: 1 }} />
        </svg>
        <span className="num absolute inset-0 grid place-items-center text-xs">{Math.round(ratio * 100)}%</span>
      </div>
      <div>
        <p className="num text-lg font-bold">
          {minutes}<span className="text-sm font-normal text-slate-400"> / {goal} min</span>
        </p>
        <p className="text-xs text-slate-400">{ratio >= 1 ? "Weekly goal met" : `${goal - minutes} min to this week's goal`}</p>
      </div>
    </div>
  );
}
