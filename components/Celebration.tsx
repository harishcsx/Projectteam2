"use client";
import { useCallback, useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { motion } from "framer-motion";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MilestoneIcon } from "./MilestoneIcon";

type M = { id: string; code: string; title: string; description: string; icon: string; xp: number; earned: boolean; seen: boolean; category: string };

const MEANING: Record<string, string> = {
  STREAK: "Consistency beats intensity. Small daily steps compound.",
  SKILL: "Mastery is now on record and counts toward every role that needs it.",
  ROLE: "Your evidence-backed fit crossed a new threshold.",
  EVIDENCE: "More proof means narrower, more honest ranges.",
  PATH: "Your plan is adapting to how you actually learn.",
};
const PRIORITY = ["STREAK", "ROLE", "SKILL", "PATH", "EVIDENCE"];

/** Global: one confetti modal for newly earned milestones (several at once are grouped). */
export function Celebration() {
  const [batch, setBatch] = useState<M[]>([]);
  const check = useCallback(async () => {
    try {
      const p = await api<{ milestones: M[] }>("/api/progress");
      const unseen = p.milestones.filter((m) => m.earned && !m.seen);
      unseen.sort((a, b) => PRIORITY.indexOf(a.category) - PRIORITY.indexOf(b.category) || b.xp - a.xp);
      setBatch(unseen);
    } catch {
      /* not signed in */
    }
  }, []);
  useEffect(() => {
    check();
    window.addEventListener("ss:progress", check);
    return () => window.removeEventListener("ss:progress", check);
  }, [check]);
  const hero = batch[0];
  useEffect(() => {
    if (!hero) return;
    const colors = ["#14B8A6", "#5EEAD4", "#F59E0B", "#FCD34D"];
    confetti({ particleCount: 120, spread: 75, origin: { y: 0.6 }, colors, zIndex: 100 });
    setTimeout(() => confetti({ particleCount: 60, angle: 60, spread: 55, origin: { x: 0 }, colors, zIndex: 100 }), 250);
    setTimeout(() => confetti({ particleCount: 60, angle: 120, spread: 55, origin: { x: 1 }, colors, zIndex: 100 }), 400);
  }, [hero]);
  async function close() {
    const ids = batch.map((m) => m.id);
    setBatch([]);
    await Promise.all(ids.map((id) => api(`/api/milestones/${id}/seen`, { method: "POST", json: {} }).catch(() => undefined)));
  }
  const totalXp = batch.reduce((t, m) => t + m.xp, 0);
  return (
    <Dialog open={!!hero} onOpenChange={(o) => !o && close()}>
      {hero && (
        <DialogContent className="text-center">
          <motion.div initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-teal to-amber shadow-lg shadow-teal/30">
            <MilestoneIcon name={hero.icon} className="h-11 w-11 text-ink" />
          </motion.div>
          <p className="mt-4 text-xs uppercase tracking-widest text-teal-soft">{batch.length > 1 ? `${batch.length} milestones unlocked` : "Milestone unlocked"}</p>
          <DialogTitle className="mt-1 text-2xl">{hero.title}</DialogTitle>
          <DialogDescription className="mt-2">{hero.description}</DialogDescription>
          <p className="mt-3 text-sm text-slate-400">{MEANING[hero.category]}</p>
          {batch.length > 1 && (
            <div className="mt-4 grid grid-cols-2 gap-2 text-left">
              {batch.slice(1).map((m) => (
                <div key={m.id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-ink/40 px-2.5 py-2">
                  <MilestoneIcon name={m.icon} className="h-4 w-4 shrink-0 text-amber" />
                  <span className="truncate text-xs">{m.title}</span>
                  <span className="num ml-auto text-[10px] text-amber-soft">+{m.xp}</span>
                </div>
              ))}
            </div>
          )}
          <p className="num mt-4 text-3xl font-bold text-amber">+{totalXp} XP</p>
          <Button className="mt-5 w-full" onClick={close}>Keep going</Button>
        </DialogContent>
      )}
    </Dialog>
  );
}
